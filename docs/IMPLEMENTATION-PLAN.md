# MVP implementation plan

Working document. Review each milestone's implementation plan before starting it, then update this document as decisions are made.

## First review: design system

Approved. See [Design](DESIGN.md). Apply it to the login screen and the first expense workflow.

## 1. Owner access

Approved plan:

- **Account:** use one password with no username, registration, or email recovery. A local command generates the password hash, which is configured as a server environment variable. Replace the hash to change the password.
- **Sessions:** store revocable sessions in PostgreSQL. They last 90 days and renew with use. Changing the password invalidates all sessions. The web app uses an `HttpOnly` cookie, and Android keeps its token in secure device storage.
- **API:** require a session for every route except sign-in and health. Limit sign-in attempts.
- **Screens:** add a password login with incorrect-password and connection-error states, followed by a placeholder expenses screen with a sign-out action.
- **Android offline:** require a connection for the first sign-in. Later, open the app offline with the saved session. If the session expires, ask the owner to sign in again before synchronizing. Session expiry must not delete pending expenses once offline capture exists.

This milestone adds the first PostgreSQL migration, for sessions.

**Done when** the owner can sign in and out on both platforms, Android reopens in airplane mode with an active session, and unauthenticated requests to protected routes are rejected.

## 2. Basic online expenses

Add an expenses migration and API operations to create and list expenses. Show recorded expenses in the web app. Start with a cash expense in PEN and use a client-generated ID that stays the same when the request is retried.

**Done when** an expense can be created online and viewed in the web list, and retrying its creation produces one record.

## 3. Offline capture on Android

Save pending expenses in SQLite and let the owner correct them before they synchronize. Upload pending expenses when the app opens with a connection or reconnects while in use.

**Done when** an expense created in airplane mode survives an app restart, syncs after reconnection, and appears exactly once in the web list even if the upload is retried.
