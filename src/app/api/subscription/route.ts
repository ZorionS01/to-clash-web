import {
  DEFAULT_FLAG,
  buildSubscriptionHeaders,
  buildUpstreamSubscriptionUrl,
  getAirportBySlug,
} from "@/lib/clash-config"
import { requestUpstream } from "@/lib/upstream-http"

const FORWARDED_RESPONSE_HEADERS = [
  "subscription-userinfo",
  "profile-update-interval",
  "profile-title",
  "profile-web-page-url",
  "support-url",
]

export async function GET(request: Request) {
  const url = new URL(request.url)
  const airport = getAirportBySlug(url.searchParams.get("airport") ?? "")
  const token = url.searchParams.get("token")?.trim()
  const flag = url.searchParams.get("flag")?.trim() || DEFAULT_FLAG

  if (!token) {
    return new Response("Missing token.", {
      status: 400,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    })
  }

  const upstreamUrl = buildUpstreamSubscriptionUrl(airport, token, flag)

  try {
    const upstream = await requestUpstream(upstreamUrl, {
      headers: buildSubscriptionHeaders(airport),
    })
    const responseHeaders = buildResponseHeaders(upstream.headers)

    if (upstream.proxyUsed) {
      responseHeaders.set("x-upstream-proxy", upstream.proxyUsed)
    }

    return new Response(new Uint8Array(upstream.body), {
      status: upstream.status,
      headers: responseHeaders,
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Upstream subscription failed."

    return new Response(message, {
      status: 502,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    })
  }
}

function buildResponseHeaders(upstreamHeaders: Headers) {
  const headers = new Headers({
    "content-type":
      upstreamHeaders.get("content-type") ?? "text/yaml; charset=utf-8",
    "cache-control": "no-store",
  })

  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstreamHeaders.get(name)

    if (value) {
      headers.set(name, value)
    }
  }

  return headers
}
