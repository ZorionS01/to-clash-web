export interface AirportConfig {
  label: string
  slug: string
  baseUrl: string
  subUrl: string
  userAgent: string
  appPackageName: string
}

export interface GeneratorForm {
  airportSlug: string
  email: string
  password: string
  flag: string
  token: string
}

export interface SubscriptionUserInfo {
  upload: number
  download: number
  total: number
  expire: number | null
}

export interface GeneratedConfig {
  importUrl: string
  upstreamSubscriptionUrl: string
  configFileName: string
  yaml: string
  subscriptionYaml: string
  rawSubscriptionUserInfo: string | null
  subscriptionUserInfo: SubscriptionUserInfo | null
  isPreview: boolean
}

export const COMMON_SUBSCRIPTION_HEADERS = {
  "x-auth-token": "K9rM2bA7vP5wN8x",
  "x-client-platform": "all-platform",
} as const

export const AIRPORTS = [
  {
    label: "青云梯",
    slug: "qingyunti",
    baseUrl: "https://qytapi.web.ak005.com",
    subUrl: "https://qytapid.web.ak005.com",
    userAgent: "net.qytclient.app.atlas",
    appPackageName: "atlas",
  },
  {
    label: "FlyingBird",
    slug: "flyingbird",
    baseUrl: "https://fbapi.web.ak005.com",
    subUrl: "https://fbapid.web.ak005.com",
    userAgent: "net.fbclient.app",
    appPackageName: "atlas",
  },
  {
    label: "自由猫",
    slug: "ziyoumao",
    baseUrl: "https://tuc.skyoutdoors.com.cn",
    subUrl: "https://tuc.skyoutdoors.com.cn",
    userAgent: "Mozilla/5.0 (dart:io) SuperAccelerator",
    appPackageName: "atlas",
  },
  {
    label: "XXYun",
    slug: "xxyun",
    baseUrl: "https://111.229.172.122:51800",
    subUrl: "https://111.229.172.122:51800",
    userAgent: "Mozilla/5.0 (dart:io) SuperAccelerator",
    appPackageName: "atlas",
  },
  {
    label: "龙猫",
    slug: "longmao",
    baseUrl: "https://lmapi.web.ak005.com",
    subUrl: "https://lmapid.web.ak005.com",
    userAgent: "net.lmclient.app.atlas",
    appPackageName: "atlas",
  },
  {
    label: "肥猫云",
    slug: "feimaoyun",
    baseUrl: "https://fcapi.web.ak005.com",
    subUrl: "https://fcapid.web.ak005.com",
    userAgent: "net.fcclient.app.atlas",
    appPackageName: "atlas",
  },
] as const satisfies readonly AirportConfig[]

export const DEFAULT_AIRPORT_SLUG = "feimaoyun"
export const DEFAULT_FLAG = "meta"

export function createDefaultForm(): GeneratorForm {
  return {
    airportSlug: DEFAULT_AIRPORT_SLUG,
    email: "",
    password: "",
    flag: DEFAULT_FLAG,
    token: "",
  }
}

export function getAirportBySlug(slug: string): AirportConfig {
  return (
    AIRPORTS.find((airport) => airport.slug === slug) ??
    AIRPORTS.find((airport) => airport.slug === DEFAULT_AIRPORT_SLUG) ??
    AIRPORTS[0]
  )
}

export function buildLoginHeaders(config: AirportConfig) {
  return {
    "User-Agent": config.userAgent,
    Accept: "application/json",
    "Content-Type": "application/x-www-form-urlencoded",
  }
}

export function buildSubscriptionHeaders(config: AirportConfig) {
  return {
    "User-Agent": config.userAgent,
    "x-app-package-name": config.appPackageName,
    ...COMMON_SUBSCRIPTION_HEADERS,
  }
}

export function buildUpstreamSubscriptionUrl(
  config: AirportConfig,
  token: string,
  flag: string
) {
  const query = new URLSearchParams({
    flag: flag.trim() || DEFAULT_FLAG,
    token: token.trim(),
  })

  return `${config.subUrl}/api/v1/client/subscribe?${query.toString()}`
}

export function buildLocalSubscriptionUrl(form: GeneratorForm, origin: string) {
  const query = new URLSearchParams({
    airport: form.airportSlug,
    flag: form.flag.trim() || DEFAULT_FLAG,
    token: form.token.trim(),
  })

  return `${origin}/api/subscription?${query.toString()}`
}

export function generateClashConfig(
  form: GeneratorForm,
  origin: string
): GeneratedConfig {
  const airport = getAirportBySlug(form.airportSlug)
  const token = form.token.trim()
  const configFileName = `${airport.slug}-clash-verge.yaml`
  const importUrl = buildLocalSubscriptionUrl(form, origin)
  const upstreamSubscriptionUrl = buildUpstreamSubscriptionUrl(
    airport,
    token,
    form.flag
  )

  return {
    importUrl,
    upstreamSubscriptionUrl,
    configFileName,
    yaml: buildWrapperYaml(airport.slug, importUrl),
    subscriptionYaml: "",
    rawSubscriptionUserInfo: null,
    subscriptionUserInfo: null,
    isPreview: !token,
  }
}

export function withSubscriptionResult(
  result: GeneratedConfig,
  subscriptionYaml: string,
  rawSubscriptionUserInfo: string | null
): GeneratedConfig {
  return {
    ...result,
    subscriptionYaml,
    rawSubscriptionUserInfo,
    subscriptionUserInfo: parseSubscriptionUserInfo(rawSubscriptionUserInfo),
    isPreview: false,
  }
}

export function parseSubscriptionUserInfo(
  header: string | null
): SubscriptionUserInfo | null {
  if (!header) {
    return null
  }

  const values = new Map<string, number>()

  for (const part of header.split(";")) {
    const [key, rawValue] = part.split("=").map((value) => value.trim())
    const numberValue = Number(rawValue)

    if (key && Number.isFinite(numberValue)) {
      values.set(key, numberValue)
    }
  }

  const total = values.get("total")

  if (!total) {
    return null
  }

  return {
    upload: values.get("upload") ?? 0,
    download: values.get("download") ?? 0,
    total,
    expire: values.get("expire") ?? null,
  }
}

export function formatBytes(value: number) {
  const units = ["B", "KB", "MB", "GB", "TB"]
  let size = value
  let unitIndex = 0

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex += 1
  }

  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}

export function formatExpireDate(value: number | null) {
  if (!value) {
    return "未知"
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value * 1000))
}

function buildWrapperYaml(providerName: string, importUrl: string) {
  return `# Generated by toClash Web.
# 推荐在 Clash Verge 中直接导入下面这个订阅 URL：
# ${importUrl}
mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: true

proxy-providers:
  ${providerName}:
    type: http
    url: ${JSON.stringify(importUrl)}
    path: ${JSON.stringify(`./providers/${providerName}.yaml`)}
    interval: 43200
    health-check:
      enable: true
      url: "https://www.gstatic.com/generate_204"
      interval: 300

proxy-groups:
  - name: 节点选择
    type: select
    use:
      - ${providerName}
    proxies:
      - 自动选择
      - DIRECT
  - name: 自动选择
    type: url-test
    use:
      - ${providerName}
    url: "https://www.gstatic.com/generate_204"
    interval: 300

rules:
  - GEOIP,CN,DIRECT
  - MATCH,节点选择
`
}
