# Design

Visual direction for the web and Android apps: a white, neutral interface with one blue accent and amounts that are easy to scan. The MVP supports light mode only.

## Colors

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#FFFFFF` | Screens and containers |
| `text` | `#111111` | Primary text and amounts |
| `textMuted` | `#666666` | Dates, hints, and secondary text |
| `divider` | `#E5E5E5` | Row separators and container borders |
| `border` | `#8C8C8C` | Input and secondary button borders |
| `surfaceMuted` | `#EEEEEE` | Segmented control background |
| `accent` | `#1D4ED8` | Actions, links, selection, and focus |
| `accentPressed` | `#1E40AF` | Pressed primary buttons |
| `onAccent` | `#FFFFFF` | Text on the accent color |
| `accentSoft` | `#E8EDFB` | Selected and informational backgrounds |
| `warning` / `warningSoft` | `#854D0E` / `#FDF3D7` | Pending sync |
| `error` / `errorSoft` | `#B42318` / `#FDECEA` | Errors and destructive actions |

Always pair status colors with text. Expense amounts use the primary text color, not red.

## Typography

- **Space Grotesk:** headings and amounts. Use semibold and tabular figures for amounts.
- **Inter:** all other text, inputs, and buttons.
- **Sizes:** 14 for secondary text, 16 for body text and inputs, 20 for headings, and 32 for the sign-in title, totals, and the amount input.

## Layout

- Use spacing in multiples of 4 px and a corner radius of 4 px.
- Make buttons and inputs at least 48 px high.
- Separate content with thin dividers. Do not use shadows.
- Center web content in a column about 720 px wide. Use the full width on Android.

## Shared components

Start with a button, text field, expense row, notice, and empty state. Add other components when a workflow needs them.

## Sign in

Center a playful greeting, an animated cat accountant with a monocle, and the password form in a narrow column. The cat covers its eyes while a hidden password is typed, peeks when the password is visible, and drops its monocle on errors. The greeting also changes when the password is incorrect. Its animation is decorative and stops when the system asks for reduced motion.

Password fields include a control to show or hide the password, warn about Caps Lock on web, and clear the previous error when the owner types.

## Monthly expenses

Show the month, its total, and expenses grouped by date, with amounts aligned to the right. Amounts read `S/ 1,234.50` or `US$ 1,234.50`. Each row shows its category, or "Sin categoría", on the same line as its status. Under the total, a compact wrapping summary lists the amount of each category, highest first; leave it out when no expense has one.

With expenses in US dollars, currencies stay apart and are never added together, soles first: the totals sit side by side and wrap when they do not fit, each currency has its own category summary, separated by a divider, and its own pending count and amount. A month in dollars only shows no total in soles.

Place Add expense in the header on web and in a fixed footer on Android.

- **Empty:** explain that the month has no expenses and offer Add expense.
- **Load error:** explain the problem and offer Retry. Android keeps local pending expenses visible, says that synchronized ones need a connection, and shows no total for them until they load.
- **Pending sync (Android):** label the row and let the owner open it to make corrections. Exclude pending expenses from the monthly total and show their count and amount separately.
- **Rejected by the API (Android):** label the row as not synchronized and let the owner review it.

A card purchase also shows, on the category's line, the brand icon with the last four digits (or the name) and "Se paga el 5 feb", with the year when it differs from the purchase's. Pending purchases show the card but no payment date, and direct payments show nothing extra.

Every row opens: a synchronized expense to edit it, and one on the device to correct or review it.

## Add expense

Open a dialog on web and a full screen on Android. Focus the amount first; inside its field, a segmented control offers S/ and US$, starting in soles for a new expense. The field's label and errors name the chosen currency, and choosing one keeps the keyboard open. Then come the description and the date, which defaults to today. Then offer the optional category as wrapping choices, with "Sin categoría" to clear it. Both choices are radio buttons for keyboards and screen readers. An expense keeps a deleted category, shown as selected and marked "(eliminada)", until the owner changes it. With cards, a "Forma de pago" choice follows: "Efectivo / Yape / Plin", selected by default, and one choice per card with its brand icon, name and digits. Without cards it is left out. A deleted card is handled like a deleted category.

Forms focus their first field, and on Android the keyboard opens with it.

- **Validation error:** show the message below the field.
- **Save error (web):** keep the entered values and retry with the same expense ID.
- **Android:** store the expense on the device and close the form, with or without a connection. The row's pending label confirms that it is stored. Do not present being offline as an error.

## Edit and delete expense

Use the add form, filled with the expense and titled "Editar gasto", with "Guardar cambios" and a secondary "Eliminar".

- **Delete:** confirm first, naming the expense and its amount. Android uses a native alert and the web an in-page dialog, with a red button for the destructive choice.
- **No connection:** keep the form and its values, and say that a connection is needed.
- **Deleted elsewhere:** say so and offer to return to the list.
- **Conflict (Android):** show the local correction in the form, to replace the saved version or discard the copy.

## Categories

Reached from the menu. A field adds a category, and each row offers "Renombrar", in the form dialog, and "Eliminar", after a confirmation that says expenses keep the category. Every change needs a connection; a failure keeps the typed text.

## Cards

Reached from the menu. Each row shows the brand icon, name, digits, closing day and payment day, and offers "Editar" and "Eliminar". "Agregar tarjeta" and "Editar" open a form dialog with the name, the brand as choices with icons, the optional last four digits, and both days, each with a short explanation. Deleting asks first and says that expenses keep the card. Every change needs a connection; a failure keeps the typed values.

Brand icons are small card drawings in the brand's colors, always next to text; other brands use a plain gray card.
