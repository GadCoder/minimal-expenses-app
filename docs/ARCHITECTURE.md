# Architecture

The MVP includes a web app and an installable Android app built with Expo and React Native. Both use a TypeScript HTTP API backed by PostgreSQL. The web app and API are deployed together on Dokploy under the same origin, with API routes under `/api/v1`. Android is distributed separately and connects to the same API.

## Repository layout

```text
apps/
  client/
    app/                 # Expo routes and navigation
    src/
      features/          # Screens and workflows
      ui/                # Shared components
      api/               # HTTP client and session handling
      offline/           # Android SQLite storage and synchronization
  server/
    src/
      config/            # Enabled features
      modules/           # Business rules and API routes
    migrations/
packages/
  contracts/             # Shared API schemas and types
```

Create feature folders as their workflows are implemented.

## Server modules

The API runs as a single application. The planned modules cover access, expenses and categories, cards, installments, fixed expenses, monthly summary, cash forecast, and exchange rates. Each module exposes the operations other modules need. Billing and forecasting rules run on the server.

Server configuration enables features and validates their declared dependencies at startup. The API exposes the enabled features so the client can adjust navigation. Disabling a feature disables access to its routes and preserves its stored data.

## Android offline capture

Android keeps pending expenses in SQLite across app restarts and uses the most recently downloaded categories and cards. Pending expenses can be corrected offline. When the app opens with a connection or reconnects while in use, it sends pending expenses to the API.

Android assigns each expense a stable ID before saving it. The API uses that ID to recognize a retried creation request. A single runner sends the oldest expense first and removes the local copy only after the API confirms it, or answers that the expense was deleted. An expense the API refuses stays on the device until the owner corrects or discards it, and one being edited is not sent. The summary, forecast, and edits or deletions of synchronized expenses require a connection in the MVP.

## Editing and deleting

An update replaces the amount, description, and date of an expense, and the last write wins. It replaces the currency only when the request names one, and the category or card only when the request names one or null, so a client that does not know about them keeps them. A deletion removes the expense and keeps only its ID, including an ID the API has not received yet. Creating a deleted ID is refused, so a late retry cannot bring an expense back. Creation and deletion of the same ID take turns on a PostgreSQL advisory lock, which keeps this true when they arrive together.

## Currencies

An expense is in PEN or US dollars and stores its own amount in cents of that currency; nothing is converted. A creation without a currency is in PEN and an update without one keeps the current one, so a client that does not know about currencies changes neither. A month returns a total for each currency in `totals`; `totalCents` remains the PEN total. A client that does not know about currencies shows expenses in dollars as if they were in soles, so it should be updated once there are any.

## Categories

An expense has at most one category. Deleting a category only marks it, so its expenses keep it and clients can still name it. Names are unique regardless of case, including deleted ones, through a database index. Creating a deleted name restores that category. A creation accepts a deleted category, because a pending expense may have it, and compares the category when it is repeated.

The API returns every category, active and deleted, in Spanish alphabetical order, and clients keep that order. The category summaries of a month, one for each currency, are computed on the client from the listed expenses, so they always match the totals. Android keeps the last downloaded list in SQLite, replaced in one statement. Web stores nothing.

## Cards

An expense is paid directly (`cash`, which covers cash, Yape and Plin) or with one of the owner's cards. The payment method is derived from whether it has a card, never taken from a request. A card stores a name, brand, optional last four digits, closing day and payment day; the full number is never accepted. Deleting a card only marks it, and a creation accepts a deleted card. Cards are created with an ID chosen by the client, like expenses, so a retry does not create a duplicate or bring a deleted card back. Android keeps the last downloaded list in SQLite, like categories.

The payment date of a card purchase is computed on the server when the expense is read, so changing a card's days moves the dates of its purchases. The statement closes on the first closing day on or after the purchase, and is paid on the first payment day after that closing date. A day the month does not have becomes its last day. These are calendar days, without a time zone. A purchase counts in the month it was made.

## Access

The web app and API require authentication for a single owner, who signs in with one password. The server is configured with its scrypt hash. Sessions are stored in PostgreSQL, last 90 days, renew with use, and can be revoked. Changing the password hash invalidates them all. Only a hash of each session token is stored.

The web app receives the token in an `HttpOnly`, `SameSite=Strict` cookie. Android keeps it in secure device storage and sends it as a bearer token. A global server hook requires a session on every route, except those that declare themselves public (sign-in and health). Access through Tailscale remains a deployment option.

## First end-to-end milestone

Sign in, create an expense on Android in airplane mode, close and reopen the app, restore connectivity, and confirm that the expense appears exactly once in the web list even if the upload is retried.
