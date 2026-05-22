import { buildLoginHeaders, getAirportBySlug } from "@/lib/clash-config"
import { requestUpstream } from "@/lib/upstream-http"

interface LoginRequest {
  airportSlug?: string
  email?: string
  password?: string
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as LoginRequest | null

  if (!body?.email || !body.password) {
    return Response.json({ error: "邮箱和密码不能为空。" }, { status: 400 })
  }

  const airport = getAirportBySlug(body.airportSlug ?? "")
  const loginUrl = `${airport.baseUrl}/api/v1/passport/auth/login`
  const payload = new URLSearchParams({
    email: body.email,
    password: body.password,
  })

  try {
    const response = await requestUpstream(loginUrl, {
      method: "POST",
      headers: buildLoginHeaders(airport),
      body: payload.toString(),
    })
    const text = response.body.toString("utf8")
    const data = parseJson(text)

    if (response.status < 200 || response.status >= 300) {
      return Response.json(
        { error: extractErrorDetail(data, text) },
        { status: response.status }
      )
    }

    const token = extractToken(data)

    if (!token) {
      return Response.json(
        { error: "登录成功，但响应里没有 token。" },
        { status: 502 }
      )
    }

    return Response.json({ proxyUsed: response.proxyUsed, token })
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "登录请求失败，请稍后重试。",
      },
      { status: 502 }
    )
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function extractToken(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null
  }

  const root = payload as Record<string, unknown>
  const data = root.data

  if (typeof data === "string") {
    return data
  }

  if (data && typeof data === "object") {
    const nested = data as Record<string, unknown>
    return readToken(nested)
  }

  return readToken(root)
}

function readToken(payload: Record<string, unknown>) {
  const token =
    payload.token ?? payload.auth_data ?? payload.authData ?? payload.auth

  return typeof token === "string" ? token : null
}

function extractErrorDetail(payload: unknown, text: string) {
  if (payload && typeof payload === "object") {
    const data = payload as Record<string, unknown>

    for (const key of ["message", "msg", "error", "detail"]) {
      const value = data[key]

      if (value) {
        return String(value)
      }
    }
  }

  return text.trim() || "上游接口返回空响应。"
}
