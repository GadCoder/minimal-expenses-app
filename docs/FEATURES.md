# Initial scope

A personal expense tracker for recording purchases and estimating how much of each future month's salary will be left after scheduled payments.

## Expenses

- Record the date, amount, description, currency, payment method, category, and subcategory.
- Default to Peruvian soles (PEN) and allow US dollars (USD). Keep each expense in its original currency.
- Distinguish between direct payments (cash or a digital wallet such as Yape or Plin) and credit card payments. Select the card for credit card expenses.

## Credit cards

- Add one or more credit cards and configure the billing cycle and payment due date for each card.
- Use the purchase date and statement closing date to determine whether a purchase belongs to the current or next billing cycle.
- Use the payment due date to assign the statement payment to a month in the forecast.

## Debts and installment plans

- Record the description, credit card, start date, total amount, and number of installments. Optionally enter how many installments have already been paid.
- Calculate the installment amount, the number of remaining installments, and the end date. Include outstanding installments in the months they are due.

## Fixed expenses

- Record expenses that recur monthly and specify whether they are paid directly or charged to a credit card.
- Forecast direct payments in the month they occur and credit card charges in the month the statement payment is due.

## Monthly cash forecast

- Show how much salary is left in each future month after fixed expenses, outstanding installments, and credit card payments due that month. Count each payment once, including fixed expenses or installments already included in a card payment.
- Show the amounts separately in PEN and USD, alongside a combined total in PEN.
- Retrieve exchange rates from an API and store them in the database. The provider and rate selection rules will be decided later.

## Monthly summary

- Show the month's recorded expenses and totals in a single overview.

## Design

Keep the interface simple and clean, with a quick form for recording expenses.

## Later

Budgets, savings, and the effect of direct spending on the current month's available balance are deferred to a later phase.
