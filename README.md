# Minimal Expenses

A personal expense tracker for web and Android. See the [MVP scope](docs/FEATURES.md) and [architecture](docs/ARCHITECTURE.md).

## Local development

Use Node.js 24, pnpm 12.15.0, and Docker with Compose. The Android launcher needs a compatible Expo Go installation on a connected device or emulator.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm run db:up
pnpm run db:migrate
pnpm run auth:hash-password
```

The last command asks for the owner password twice (at least 12 characters) and prints an `OWNER_PASSWORD_HASH=...` line. Replace the empty line in `.env` with it. When the input is not a terminal, the command reads the password from standard input instead.

Start the API and the web client in separate terminals.

```sh
pnpm run dev:api
pnpm run dev:web
```

Use the URL printed by Expo for the web app. The Expo development server proxies `/api` to `http://127.0.0.1:3000`, so the app and the API share an origin as they do in production. Keep `API_PORT=3000` for development. The API readiness endpoint checks the connection to PostgreSQL.

```sh
curl --fail http://127.0.0.1:3000/api/v1/health
```

Run `pnpm run dev:android` to launch the Android client in Expo Go. It reaches the API through the same proxy, using the address of the Expo development server, so a phone must be on the same network as your computer. While that server runs, the API's sign-in is reachable from that network.

## Install on a phone

`pnpm run android:install` builds a standalone app and installs it on the connected Android device, or on the emulator when no phone is connected. Run it again to update the app and keep its data. It needs Java 17 and the Android SDK.

Pair the phone once over Wi-Fi: enable **Wireless debugging** in the developer options, choose **Pair device with pairing code**, and run `adb pair <ip>:<pairing-port>`. If the phone is not detected later, run `adb connect <ip>:<port>` with the port shown on the main Wireless debugging screen.

The API address is fixed in each build. By default it is this computer's address on port 3000, so set `API_HOST=0.0.0.0` in `.env`, restart the API, and keep the phone on the same network. Run the command again if the computer's address changes. To use a deployed API instead:

```sh
EXPO_PUBLIC_API_URL=https://expenses.example.com pnpm run android:install
```

These builds are signed with the Expo template's debug key and are for personal use only.

## Access

The app has one owner and one password. Every API route requires a session, except sign-in and health. Sessions last 90 days, renew with use, and are stored in PostgreSQL. To change the password, generate a new hash, replace `OWNER_PASSWORD_HASH`, and restart the API. This ends every session.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | required | PostgreSQL connection |
| `OWNER_PASSWORD_HASH` | required | Output of `pnpm run auth:hash-password` |
| `API_HOST`, `API_PORT` | `127.0.0.1`, `3000` | API listen address |
| `COOKIE_SECURE` | `true` | Set to `false` only for local HTTP, as `.env.example` does |
| `TRUST_PROXY` | `false` | `true`, `false`, or trusted proxy addresses (IPs, CIDR ranges, `loopback`, `linklocal`, `uniquelocal`). Behind Dokploy, use `uniquelocal` so the sign-in limit applies to each client |
| `EXPO_PUBLIC_API_URL` | none | Android only: the API's origin, without `/api`. Required for release builds. Set it in the shell or build environment, not in `.env` |

Sign-in allows 10 attempts per address every 15 minutes. The count is kept in memory and resets when the API restarts.

In production, apply migrations with `node apps/server/dist/migrate-cli.js` (with `DATABASE_URL` set) before starting the API.

## Checks

Tests need the local PostgreSQL service. They create and use a separate `expenses_test` database.

If the PostgreSQL port is in use, update both `POSTGRES_PORT` and the port in `DATABASE_URL` in `.env` before starting the services.

```sh
pnpm run typecheck
pnpm run build
pnpm run test
pnpm run db:down
```

The build exports the web client to `apps/client/dist` and compiles the API to `apps/server/dist`. The local PostgreSQL volume is retained when the database is stopped.
