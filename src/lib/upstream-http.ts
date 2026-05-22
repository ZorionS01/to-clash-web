import http from "node:http"
import https from "node:https"
import net from "node:net"
import { Duplex } from "node:stream"
import tls from "node:tls"
import zlib from "node:zlib"

interface UpstreamRequestOptions {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
}

interface NormalizedRequestOptions {
  method: string
  headers: Record<string, string>
  body?: string
  timeoutMs: number
}

export interface UpstreamResponse {
  status: number
  headers: Headers
  body: Buffer
  proxyUsed: string | null
}

export async function requestUpstream(
  url: string,
  options: UpstreamRequestOptions = {}
): Promise<UpstreamResponse> {
  const requestOptions = normalizeOptions(options)
  const errors: string[] = []

  try {
    return await requestDirect(url, requestOptions)
  } catch (error) {
    errors.push(`direct: ${formatError(error)}`)
  }

  for (const proxyUrl of getProxyCandidates()) {
    try {
      return await requestViaHttpProxy(url, proxyUrl, requestOptions)
    } catch (error) {
      errors.push(`${proxyUrl}: ${formatError(error)}`)
    }
  }

  throw new Error(
    `无法连接上游接口。${errors.join("；")}。如本机客户端可登录，请确认 HTTP 代理端口，或设置 UPSTREAM_PROXY=http://127.0.0.1:7897 后重启。`
  )
}

function normalizeOptions(options: UpstreamRequestOptions) {
  return {
    method: options.method ?? "GET",
    headers: {
      "Accept-Encoding": "identity",
      ...(options.headers ?? {}),
    },
    body: options.body,
    timeoutMs: options.timeoutMs ?? 15000,
  }
}

async function requestDirect(
  url: string,
  options: NormalizedRequestOptions
): Promise<UpstreamResponse> {
  const response = await fetch(url, {
    method: options.method,
    headers: options.headers,
    body: options.body,
    cache: "no-store",
    signal: AbortSignal.timeout(options.timeoutMs),
  })
  const body = Buffer.from(await response.arrayBuffer())

  return {
    status: response.status,
    headers: response.headers,
    body,
    proxyUsed: null,
  }
}

function requestViaHttpProxy(
  url: string,
  proxyUrl: string,
  options: NormalizedRequestOptions
): Promise<UpstreamResponse> {
  const target = new URL(url)

  if (target.protocol !== "https:") {
    return requestHttpThroughProxy(target, proxyUrl, options)
  }

  return requestHttpsThroughProxy(target, proxyUrl, options)
}

function requestHttpThroughProxy(
  target: URL,
  proxyUrl: string,
  options: NormalizedRequestOptions
): Promise<UpstreamResponse> {
  const proxy = new URL(proxyUrl)

  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        hostname: proxy.hostname,
        port: Number(proxy.port || 80),
        method: options.method,
        path: target.toString(),
        headers: {
          ...options.headers,
          Host: target.host,
        },
        timeout: options.timeoutMs,
      },
      (response) => {
        collectResponse(response, proxyUrl).then(resolve, reject)
      }
    )

    request.on("error", reject)
    request.on("timeout", () => request.destroy(new Error("request timeout")))

    if (options.body) {
      request.write(options.body)
    }

    request.end()
  })
}

function requestHttpsThroughProxy(
  target: URL,
  proxyUrl: string,
  options: NormalizedRequestOptions
): Promise<UpstreamResponse> {
  return new Promise((resolve, reject) => {
    const agent = createHttpsProxyAgent(target, proxyUrl, options.timeoutMs)
    const request = https.request(
      target,
      {
        agent,
        method: options.method,
        headers: options.headers,
        timeout: options.timeoutMs,
      },
      (response) => {
        collectResponse(response, proxyUrl).then(resolve, reject)
      }
    )

    request.on("error", reject)
    request.on("timeout", () => request.destroy(new Error("request timeout")))

    if (options.body) {
      request.write(options.body)
    }

    request.end()
  })
}

function createHttpsProxyAgent(
  target: URL,
  proxyUrl: string,
  timeoutMs: number
) {
  return new ProxyHttpsAgent(target, proxyUrl, timeoutMs)
}

class ProxyHttpsAgent extends https.Agent {
  constructor(
    private readonly target: URL,
    private readonly proxyUrl: string,
    private readonly timeoutMs: number
  ) {
    super({ keepAlive: false })
  }

  override createConnection(
    options: net.NetConnectOpts,
    callback?: (error: Error | null, socket: Duplex) => void
  ) {
    void options

    if (!callback) {
      throw new Error("ProxyHttpsAgent requires callback-style connection")
    }

    const proxy = new URL(this.proxyUrl)
    const targetHostname = this.target.hostname
    const socket = net.connect(Number(proxy.port || 80), proxy.hostname)

    socket.setTimeout(this.timeoutMs)
    socket.once("timeout", () => {
      socket.destroy(new Error("proxy connect timeout"))
    })
    socket.once("error", callback)
    socket.once("connect", () => {
      socket.write(
        `CONNECT ${targetHostname}:443 HTTP/1.1\r\nHost: ${targetHostname}:443\r\nProxy-Connection: close\r\n\r\n`
      )
    })

    let response = Buffer.alloc(0)

    socket.on("data", function onData(chunk: Buffer) {
      response = Buffer.concat([response, chunk])

      const headerEnd = response.indexOf("\r\n\r\n")
      if (headerEnd === -1) {
        return
      }

      socket.off("data", onData)

      const statusLine = response
        .toString("ascii", 0, headerEnd)
        .split("\r\n")[0]
      if (!/^HTTP\/1\.[01] 2\d\d/.test(statusLine)) {
        socket.destroy()
        callback(new Error(`proxy CONNECT failed: ${statusLine}`), socket)
        return
      }

      const tlsSocket = tls.connect({
        socket,
        servername: targetHostname,
      })

      tlsSocket.once("secureConnect", () => callback(null, tlsSocket))
      tlsSocket.once("error", callback)
    })

    return undefined
  }
}

function collectResponse(
  response: http.IncomingMessage,
  proxyUsed: string | null
): Promise<UpstreamResponse> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []

    response.on("data", (chunk) => chunks.push(Buffer.from(chunk)))
    response.on("error", reject)
    response.on("end", () => {
      try {
        const encodedBody = Buffer.concat(chunks)
        const body = decodeBody(
          encodedBody,
          getHeader(response.headers, "content-encoding")
        )

        resolve({
          status: response.statusCode ?? 502,
          headers: toHeaders(response.headers),
          body,
          proxyUsed,
        })
      } catch (error) {
        reject(error)
      }
    })
  })
}

function decodeBody(body: Buffer, contentEncoding: string | null) {
  const encoding = contentEncoding?.toLowerCase().trim()

  if (encoding === "gzip") {
    return zlib.gunzipSync(body)
  }

  if (encoding === "deflate") {
    return zlib.inflateSync(body)
  }

  if (encoding === "br") {
    return zlib.brotliDecompressSync(body)
  }

  return body
}

function toHeaders(headers: http.IncomingHttpHeaders) {
  const result = new Headers()

  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) {
      result.set(key, value.join(", "))
    } else if (value) {
      result.set(key, String(value))
    }
  }

  return result
}

function getHeader(headers: http.IncomingHttpHeaders, name: string) {
  const value = headers[name]

  if (Array.isArray(value)) {
    return value[0] ?? null
  }

  return value ? String(value) : null
}

function getProxyCandidates() {
  const candidates = [
    process.env.UPSTREAM_PROXY,
    process.env.HTTPS_PROXY,
    process.env.HTTP_PROXY,
    "http://127.0.0.1:7897",
    "http://127.0.0.1:7890",
  ].filter(Boolean) as string[]

  return [...new Set(candidates)]
}

function formatError(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}
