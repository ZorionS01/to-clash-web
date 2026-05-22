# toClash Web

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-black)](https://nextjs.org/)

toClash Web is a local web tool for turning supported mobile-client airport
subscriptions into Clash Verge import URLs. It runs on your own machine, keeps
account credentials local, and proxies upstream subscription requests through
Next.js Route Handlers so Clash Verge can read node data and subscription usage
headers.

Repository: [ZorionS01/to-clash-web](https://github.com/ZorionS01/to-clash-web)

## Features

- Login with a supported airport account and fetch the client token locally.
- Generate a Clash Verge subscription URL backed by a local proxy endpoint.
- Forward subscription metadata such as traffic usage and expiration time.
- Preview and download a fallback Clash YAML wrapper.
- Optional upstream HTTP proxy support for local network environments.

## Tech Stack

- **Framework:** Next.js App Router, React
- **Language:** TypeScript 5
- **Styling:** TailwindCSS v4, shadcn/ui
- **State:** Zustand
- **Networking:** native `fetch` first, local Route Handlers for upstream proxying
- **Tooling:** ESLint, Prettier

TanStack Query is planned for a later version when remote data caching and
mutation flows become more complex.

## Supported Airports

- 青云梯
- FlyingBird
- 自由猫
- XXYun
- 龙猫
- 肥猫云

## Getting Started

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000), choose an airport, log in,
generate the subscription URL, and import that URL into Clash Verge.

Do not import the downloaded YAML as the primary subscription. Clash Verge
should import the generated local URL, for example:

```text
http://127.0.0.1:3000/api/subscription?airport=feimaoyun&flag=meta&token=...
```

The local server must stay running for Clash Verge refreshes to work.

## Upstream Proxy

If the official client can log in but this web tool cannot reach the upstream
airport API, configure a local HTTP proxy:

```bash
copy .env.example .env.local
```

Then edit `.env.local`:

```env
UPSTREAM_PROXY=http://127.0.0.1:7897
```

Common local proxy ports are `7897`, `7890`, and `10808`. Restart the dev server
after changing environment variables.

## Scripts

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm run format:check
```

## Security Notes

- Credentials are submitted only to the local Next.js server.
- Tokens appear in the generated local subscription URL. Do not share that URL.
- This project does not store accounts, passwords, or tokens in a database.

## License

MIT
