// Expense days are plain YYYY-MM-DD strings, and months are YYYY-MM. A Date is only used
// to read the local calendar, always at noon so no time zone change can move the day.

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

/** The local calendar day of a Date. */
export const toDateString = (date: Date): string =>
  `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Returns null unless the value is a real day. */
export function fromDateString(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(2000, 0, 1, 12);
  // Unlike the constructor, this keeps years below 100 as they are.
  date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() > 0 && toDateString(date) === value ? date : null;
}

export const monthOf = (day: string): string => day.slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const months = year * 12 + number - 1 + delta;
  return `${pad(Math.floor(months / 12), 4)}-${pad((months % 12) + 1)}`;
}

/** "Diciembre 2026" */
export function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const name = MONTHS[number - 1]!;
  return `${name[0]!.toUpperCase()}${name.slice(1)} ${year}`;
}

/** "26 de diciembre de 2026" */
export function longDate(day: string): string {
  const date = fromDateString(day)!;
  return `${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

/** "5 feb", with the year when it is not that of `from`. Years may have more than four digits. */
export function shortDate(day: string, from: string): string {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const text = `${date} ${MONTHS[month - 1]!.slice(0, 3)}`;
  return year === Number(from.split('-')[0]) ? text : `${text} ${year}`;
}

/** "Hoy", "Ayer", or "Jueves 24 de diciembre". */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Hoy';
  const yesterday = fromDateString(today)!;
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === toDateString(yesterday)) return 'Ayer';

  const date = fromDateString(day)!;
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}
