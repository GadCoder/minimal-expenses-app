# MVP implementation plan

Working document. Review each milestone's implementation plan before starting it, then update this document as decisions are made.

## First review: design system

Approved. See [Design](DESIGN.md). Apply it to the login screen and the first expense workflow.

## 1. Owner access

Implemented. Approved plan:

- **Account:** use one password with no username, registration, or email recovery. A local command generates the password hash, which is configured as a server environment variable. Replace the hash to change the password.
- **Sessions:** store revocable sessions in PostgreSQL. They last 90 days and renew with use. Changing the password invalidates all sessions. The web app uses an `HttpOnly` cookie, and Android keeps its token in secure device storage.
- **API:** require a session for every route except sign-in and health. Limit sign-in attempts.
- **Screens:** add a password login with incorrect-password and connection-error states, followed by a placeholder expenses screen with a sign-out action.
- **Android offline:** require a connection for the first sign-in. Later, open the app offline with the saved session. If the session expires, ask the owner to sign in again before synchronizing. Session expiry must not delete pending expenses once offline capture exists.

This milestone adds the first PostgreSQL migration, for sessions.

**Done when** the owner can sign in and out on both platforms, Android reopens in airplane mode with an active session, and unauthenticated requests to protected routes are rejected.

## 2. Basic online expenses

Implemented. Approved plan:

- **Scope:** add cash expenses in PEN with an amount, description, and date from web and Android. Show a month's expenses grouped by day with the total, and let the owner move between months.
- **Screens:** replace the placeholder with the monthly expenses screen, including loading, empty, and error states. Add expense opens as a dialog on web and a full screen on Android. The cat mascot appears in the empty state, and sign-out moves to a discreet menu.
- **Idempotent creation:** the client creates the expense ID when the form opens and keeps it across retries. The API returns the stored expense when the same request is repeated and rejects a reused ID with different data.
- **Amounts and dates:** store amounts as integer cents. An expense date is a calendar day without a time or time zone.
- **No connection:** explain the problem and keep the entered values. Offline storage belongs to the next milestone.

Categories, cards, USD, and editing or deleting expenses are out of scope. See milestone 4 for editing and deleting.

**Done when** an expense created on Android appears in the web list, and retrying its creation produces one record.

## 3. Offline capture on Android

Implemented. Approved plan:

- **Saving:** Android stores every new expense in SQLite first, with or without a connection, and then sends it. Pending expenses survive app and device restarts.
- **Synchronization:** send pending expenses when the app opens, returns to the foreground, or reconnects while in use. There is no synchronization while the app is closed. An expense stops being pending only after the API confirms it, and retries reuse its ID.
- **Pending expenses:** show them on their day with a label, exclude them from the monthly total, and show their count and amount separately. The owner can correct or discard them.
- **Rejected expenses:** label them for review and let the owner correct or discard them.
- **No connection:** show pending expenses and a notice. Synchronized expenses still require a connection.
- **Sessions:** pending expenses remain when the session expires or the owner signs out, and are sent after the next sign-in. Signing out with pending expenses asks for confirmation first.

The web app does not change and still requires a connection.

**Done when** an expense created in airplane mode survives an app restart, can be corrected, syncs after reconnection, and appears exactly once in the web list even if the upload is retried.

## 4. Edit and delete expenses

Implemented. Approved plan:

- **Editing:** open any expense from the list, on web or Android, in the same form used to add one. The amount, description, and date can change, and a new date can move the expense to another month.
- **Deleting:** delete from the same screen after a confirmation. There is no trash or undo.
- **Connection:** synchronized expenses require a connection to edit or delete. A failure keeps the entered values. Pending expenses on Android are still corrected and discarded offline.
- **Concurrent edits:** the last change wins.
- **Deleted IDs:** the API remembers them, so a late retry of the original creation cannot bring an expense back.
- **Conflicts:** when an earlier version of a pending expense was already saved, the owner can replace it with the local correction or discard the local copy.

**Done when** an expense edited on Android shows the change on the web, moving it between months updates both totals, and a deleted expense stays deleted after its creation is retried.

## 5. Expense categories

Implemented. Approved plan:

- **Choosing:** an expense can have one category, chosen in the form used to add, edit, or correct it. It is optional, and expenses without one show as "Sin categoría".
- **Managing:** a "Categorías" screen on web and Android creates, renames, and deletes categories. The list starts with Comida, Transporte, Casa, and Salud, in alphabetical order. Names are unique regardless of case.
- **Renaming:** the new name also appears on earlier expenses.
- **Deleting:** the category is no longer offered, but expenses that have it keep it.
- **Month:** each expense shows its category, and a summary under the total shows the amount for each one, from highest to lowest. Pending expenses are not included, as in the total.
- **Offline:** Android offers the most recently downloaded categories for new and pending expenses. Managing categories requires a connection.

Subcategories, colors, icons, budgets, filters, and manual ordering are out of scope.

**Done when** a category created on the web can be used on Android without a connection, renaming it updates earlier expenses, and the category amounts add up to the monthly total.

## 6. Expenses in US dollars

Implemented. Approved plan:

- **Choosing:** the expense form offers S/ and US$ next to the amount. New expenses start in soles, and the currency can be corrected later.
- **Storing:** each expense keeps its original currency. Existing expenses stay in soles.
- **Month:** totals, category amounts, and pending amounts are separate for each currency. A month without dollars looks as it did before.
- **Offline:** the currency works without a connection on Android.

Exchange rates and a combined total in soles are left for the monthly forecast.

**Done when** an expense in dollars saved offline on Android appears on the web in dollars, and each currency's category amounts add up to its total.

## 7. Credit cards

Implemented. Approved plan:

- **Choosing:** an expense is paid with "Efectivo / Yape / Plin", the default, or with one of the owner's cards. Android offers the most recently downloaded cards offline.
- **Managing:** a "Tarjetas" screen creates, edits, and deletes cards. A card has a name, brand with its icon, optional last four digits, closing day, and payment day. The full number is never requested or stored. Expenses keep a deleted card.
- **Payment date:** each card purchase shows when it is paid. A purchase on the closing day belongs to that statement, and the payment is due on the first payment day after the closing date. A day the month does not have becomes its last day. Changing a card's days recalculates its purchases.
- **Month:** purchases still count in the month they were made.

Installments, fixed expenses, recording card payments, and the forecast are out of scope for both milestones.

**Done when** purchases before, on, and after the closing day show the right payment dates, and a card purchase saved offline on Android arrives with its card.
