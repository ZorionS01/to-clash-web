export async function GET() {
  const payload = {
    status: "ready",
    mode: "local-proxy",
    upstreamRequests: true,
  }

  return Response.json(payload)
}
