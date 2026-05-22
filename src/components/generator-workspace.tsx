"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Clipboard,
  Download,
  Link,
  LogIn,
  RotateCcw,
  Sparkles,
  Terminal,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  AIRPORTS,
  formatBytes,
  formatExpireDate,
  generateClashConfig,
  getAirportBySlug,
  withSubscriptionResult,
} from "@/lib/clash-config"
import { useGeneratorStore } from "@/stores/generator-store"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMPTY_OUTPUT = "生成后显示内容。"

interface ApiErrorResponse {
  error?: string
}

interface LoginResponse {
  token?: string
  error?: string
}

export function GeneratorWorkspace() {
  const form = useGeneratorStore((state) => state.form)
  const result = useGeneratorStore((state) => state.result)
  const message = useGeneratorStore((state) => state.message)
  const isBusy = useGeneratorStore((state) => state.isBusy)
  const setField = useGeneratorStore((state) => state.setField)
  const setResult = useGeneratorStore((state) => state.setResult)
  const reset = useGeneratorStore((state) => state.reset)
  const setMessage = useGeneratorStore((state) => state.setMessage)
  const setApiStatus = useGeneratorStore((state) => state.setApiStatus)
  const setBusy = useGeneratorStore((state) => state.setBusy)
  const [copied, setCopied] = useState<"url" | "yaml" | null>(null)

  const selectedAirport = useMemo(
    () => getAirportBySlug(form.airportSlug),
    [form.airportSlug]
  )
  const emailInvalid = form.email.length > 0 && !EMAIL_PATTERN.test(form.email)
  const loginDisabled =
    isBusy || emailInvalid || !form.email.trim() || !form.password.trim()
  const generateDisabled = isBusy || !form.token.trim() || !form.flag.trim()
  const usage = result?.subscriptionUserInfo
  const usedTraffic = usage ? usage.upload + usage.download : 0
  const usagePercent = usage
    ? Math.min(100, Math.round((usedTraffic / usage.total) * 100))
    : 0

  useEffect(() => {
    let ignore = false

    fetch("/api/status", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        return response.json()
      })
      .then((status: { mode?: string }) => {
        if (!ignore) {
          setApiStatus(status.mode ?? "ready")
        }
      })
      .catch(() => {
        if (!ignore) {
          setApiStatus(null)
        }
      })

    return () => {
      ignore = true
    }
  }, [setApiStatus])

  async function handleLogin() {
    setBusy(true)
    setCopied(null)
    setMessage(null)

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          airportSlug: form.airportSlug,
          email: form.email.trim(),
          password: form.password,
        }),
      })
      const data = (await response.json()) as LoginResponse

      if (!response.ok || !data.token) {
        throw new Error(data.error ?? "登录失败。")
      }

      setField("token", data.token)
      setMessage("已获取 Token。")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登录失败。")
    } finally {
      setBusy(false)
    }
  }

  async function handleGenerate() {
    setBusy(true)
    setCopied(null)
    setMessage(null)

    const nextResult = generateClashConfig(form, window.location.origin)
    setResult(nextResult)

    try {
      const response = await fetch(nextResult.importUrl, { cache: "no-store" })
      const text = await response.text()

      if (!response.ok) {
        const error = parseApiError(text)
        throw new Error(error ?? text.trim() ?? "订阅拉取失败。")
      }

      const readyResult = withSubscriptionResult(
        nextResult,
        text,
        response.headers.get("subscription-userinfo")
      )

      setResult(readyResult)
      setMessage(
        readyResult.subscriptionUserInfo
          ? "本地订阅 URL 已生成，套餐信息已读取。"
          : "本地订阅 URL 已生成，上游未返回套餐信息。"
      )
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "订阅拉取失败。")
    } finally {
      setBusy(false)
    }
  }

  async function copyText(type: "url" | "yaml", value: string | undefined) {
    if (!value) {
      setMessage("请先生成订阅。")
      return
    }

    try {
      await navigator.clipboard.writeText(value)
      setCopied(type)
      setMessage(type === "url" ? "订阅 URL 已复制。" : "YAML 已复制。")
    } catch {
      setMessage("复制失败，请手动选择内容。")
    }
  }

  function handleDownload() {
    if (!result) {
      setMessage("请先生成订阅。")
      return
    }

    const blob = new Blob([result.yaml], {
      type: "text/yaml;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = result.configFileName
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    setMessage(`已下载 ${result.configFileName}。`)
  }

  return (
    <main className="min-h-svh bg-background px-4 py-6 sm:px-6 lg:px-8">
      <Card className="mx-auto max-w-7xl">
        <CardHeader className="border-b">
          <CardTitle className="text-3xl font-semibold sm:text-4xl">
            toClash Web
          </CardTitle>
          <CardDescription>
            本地代理机场 App 订阅，生成 Clash Verge 可导入 URL。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-8 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
          <section className="min-w-0">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="airport">机场</FieldLabel>
                <Select
                  value={form.airportSlug}
                  onValueChange={(value) => setField("airportSlug", value)}
                >
                  <SelectTrigger id="airport" className="w-full">
                    <SelectValue placeholder="选择机场" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {AIRPORTS.map((airport) => (
                        <SelectItem key={airport.slug} value={airport.slug}>
                          {airport.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field data-invalid={emailInvalid}>
                <FieldLabel htmlFor="email">邮箱</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  aria-invalid={emailInvalid}
                  placeholder="name@example.com"
                  onChange={(event) => setField("email", event.target.value)}
                />
                {emailInvalid ? (
                  <FieldError>邮箱格式不正确。</FieldError>
                ) : null}
              </Field>

              <Field>
                <FieldLabel htmlFor="password">密码</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  value={form.password}
                  onChange={(event) => setField("password", event.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="flag">订阅 flag</FieldLabel>
                <Input
                  id="flag"
                  value={form.flag}
                  onChange={(event) => setField("flag", event.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="token">Token</FieldLabel>
                <Input
                  id="token"
                  value={form.token}
                  placeholder="可登录获取，也可手动粘贴"
                  onChange={(event) => setField("token", event.target.value)}
                />
                <FieldDescription>{selectedAirport.slug}</FieldDescription>
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Button onClick={handleLogin} disabled={loginDisabled}>
                  <LogIn data-icon="inline-start" />
                  {isBusy ? "处理中" : "登录获取 Token"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                >
                  <Sparkles data-icon="inline-start" />
                  生成订阅 URL
                </Button>
              </div>

              <Button variant="ghost" onClick={reset}>
                <RotateCcw data-icon="inline-start" />
                重置
              </Button>

              {message ? (
                <Alert
                  variant={message.includes("失败") ? "destructive" : "default"}
                >
                  {message.includes("失败") ? (
                    <AlertCircle />
                  ) : (
                    <CheckCircle2 />
                  )}
                  <AlertTitle>状态</AlertTitle>
                  <AlertDescription>{message}</AlertDescription>
                </Alert>
              ) : null}
            </FieldGroup>
          </section>

          <section className="min-w-0">
            <Tabs defaultValue="import" className="min-w-0">
              <TabsList>
                <TabsTrigger value="import">
                  <Link data-icon="inline-start" />
                  导入
                </TabsTrigger>
                <TabsTrigger value="yaml">
                  <Terminal data-icon="inline-start" />
                  YAML
                </TabsTrigger>
              </TabsList>

              <TabsContent value="import" className="mt-5">
                <div className="flex flex-col gap-5">
                  <Field>
                    <FieldLabel htmlFor="import-url">
                      Clash Verge 订阅 URL
                    </FieldLabel>
                    <Textarea
                      id="import-url"
                      readOnly
                      value={result?.importUrl ?? EMPTY_OUTPUT}
                      className="min-h-24 resize-none font-mono text-xs leading-6"
                    />
                  </Field>

                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => copyText("url", result?.importUrl)}
                      disabled={!result?.importUrl}
                    >
                      {copied === "url" ? (
                        <CheckCircle2 data-icon="inline-start" />
                      ) : (
                        <Clipboard data-icon="inline-start" />
                      )}
                      复制订阅 URL
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleDownload}
                      disabled={!result}
                    >
                      <Download data-icon="inline-start" />
                      下载备用 YAML
                    </Button>
                  </div>

                  <Separator />

                  <div className="grid gap-4 sm:grid-cols-3">
                    <InfoItem
                      label="已用流量"
                      value={usage ? formatBytes(usedTraffic) : "-"}
                    />
                    <InfoItem
                      label="总流量"
                      value={usage ? formatBytes(usage.total) : "-"}
                    />
                    <InfoItem
                      label="到期时间"
                      value={usage ? formatExpireDate(usage.expire) : "-"}
                    />
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant={result ? "secondary" : "outline"}>
                      {result ? "本地代理" : "等待生成"}
                    </Badge>
                    <Badge variant={usage ? "secondary" : "outline"}>
                      {usage ? "套餐信息已读取" : "无套餐信息"}
                    </Badge>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="yaml" className="mt-5">
                <div className="flex flex-col gap-3">
                  <Textarea
                    readOnly
                    value={result?.yaml ?? EMPTY_OUTPUT}
                    className="min-h-[420px] resize-none overflow-auto font-mono text-xs leading-6"
                  />
                  <Button
                    variant="outline"
                    onClick={() => copyText("yaml", result?.yaml)}
                    disabled={!result?.yaml}
                  >
                    {copied === "yaml" ? (
                      <CheckCircle2 data-icon="inline-start" />
                    ) : (
                      <Clipboard data-icon="inline-start" />
                    )}
                    复制 YAML
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </section>
        </CardContent>
      </Card>
    </main>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-3xl bg-muted/40 px-4 py-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-medium">{value}</div>
    </div>
  )
}

function parseApiError(text: string) {
  try {
    const data = JSON.parse(text) as ApiErrorResponse
    return data.error
  } catch {
    return null
  }
}
