// Billing rules on plain calendar days (YYYY-MM-DD). Only integers are used, so no time zone
// can move a day.

type Day = { year: number; month: number; day: number };

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** The given day of a month, or the month's last day if it is shorter. */
const dayOfMonth = (year: number, month: number, day: number): Day => ({
  year,
  month,
  day: Math.min(day, daysInMonth(year, month)),
});

const nextMonth = ({ year, month }: Day, day: number): Day =>
  month === 12 ? dayOfMonth(year + 1, 1, day) : dayOfMonth(year, month + 1, day);

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

/**
 * The day a card purchase is paid. It enters the statement that closes on the first closing day
 * on or after the purchase, and is paid on the first payment day after that closing date.
 */
export function paymentDate(spentOn: string, closingDay: number, paymentDay: number): string {
  const [year, month, day] = spentOn.split('-').map(Number) as [number, number, number];
  let closing = dayOfMonth(year, month, closingDay);
  if (closing.day < day) closing = nextMonth(closing, closingDay);
  let payment = dayOfMonth(closing.year, closing.month, paymentDay);
  if (payment.day <= closing.day) payment = nextMonth(closing, paymentDay);
  return `${pad(payment.year, 4)}-${pad(payment.month)}-${pad(payment.day)}`;
}
