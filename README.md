# Minimal Expenses

A personal expense tracker for web and Android. See the [MVP scope](docs/FEATURES.md) and [architecture](docs/ARCHITECTURE.md).

## Local development

Use Node.js 24, pnpm 12.15.0, and Docker with Compose. The Android launcher needs a compatible Expo Go installation on a connected device or emulator.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm run db:up
```

Start the API and the web client in separate terminals.

```sh
pnpm run dev:api
pnpm run dev:web
```

Use the URL printed by Expo for the web app. Run `pnpm run dev:android` to launch the Android client. The initial client has a single placeholder screen. The API readiness endpoint checks the connection to PostgreSQL.

```sh
curl --fail http://127.0.0.1:3000/api/v1/health
```

If the PostgreSQL port is in use, update both `POSTGRES_PORT` and the port in `DATABASE_URL` in `.env` before starting the services.

```sh
pnpm run typecheck
pnpm run build
pnpm run db:down
```

The build exports the web client to `apps/client/dist` and compiles the API to `apps/server/dist`. The local PostgreSQL volume is retained when the database is stopped.
