export type HealthResponse =
  | { status: 'ok' }
  | { status: 'unavailable' };

export type SessionClient = 'web' | 'android';

export type SignInRequest = {
  password: string;
  client: SessionClient;
};

export type SessionResponse = {
  expiresAt: string;
};

export type SignInResponse = SessionResponse & {
  /** Only sent to Android. The web app receives the token in an HttpOnly cookie. */
  token?: string;
};

export type ErrorResponse = {
  message: string;
};

export type Currency = 'PEN' | 'USD';

/** The fields the owner chooses. An update replaces all of them, except those it may leave out. */
export type UpdateExpenseRequest = {
  /** In cents of the expense's currency. */
  amountCents: number;
  /** Left out, a creation is in PEN and an update keeps the current one. */
  currency?: Currency;
  description: string;
  /** A calendar day as YYYY-MM-DD. */
  spentOn: string;
  /**
   * The expense's category, or null for none. Left out, a creation has none and an update keeps
   * the current one.
   */
  categoryId?: string | null;
  /**
   * The card that paid the expense, or null for a direct payment. Left out, a creation has none
   * and an update keeps the current one.
   */
  cardId?: string | null;
};

export type CreateExpenseRequest = UpdateExpenseRequest & {
  /** A UUID chosen by the client, so a repeated request creates one expense. */
  id: string;
};

export type Expense = CreateExpenseRequest & {
  categoryId: string | null;
  currency: Currency;
  cardId: string | null;
  /** `card` when there is a card, and `cash` for every direct payment. */
  paymentMethod: 'cash' | 'card';
  /** The day a card purchase is paid, from the card's current days. Null for direct payments. */
  paymentDate: string | null;
  createdAt: string;
};

export type MonthExpensesResponse = {
  /** YYYY-MM. */
  month: string;
  /** The total of the expenses in PEN only, the same as `totals.PEN`. */
  totalCents: number;
  /** The total of each currency among the listed expenses. They are never added together. */
  totals: Record<Currency, number>;
  /** Newest day first, and newest creation first within a day. */
  expenses: Expense[];
};

export type Category = {
  id: string;
  name: string;
  /** Deleted categories are not offered, but their expenses keep them. */
  deleted: boolean;
};

export type CategoriesResponse = {
  /** Active and deleted ones, in alphabetical order. */
  categories: Category[];
};

/** The body that creates or renames a category. */
export type CategoryRequest = {
  name: string;
};

/** A 409 from a category route. `conflict` says what kind of category has the name. */
export type CategoryConflictResponse = ErrorResponse & {
  conflict: 'active' | 'deleted';
};

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'diners' | 'other';

/** What the owner chooses. The full card number is never asked for. An update replaces them all. */
export type CardFields = {
  name: string;
  brand: CardBrand;
  /** Exactly four digits, or null. Left out means null. */
  lastFour?: string | null;
  /** A day of the month, 1 to 31. In shorter months it means their last day. */
  closingDay: number;
  paymentDay: number;
};

export type CreateCardRequest = CardFields & {
  /** A UUID chosen by the client, so a repeated request creates one card. */
  id: string;
};

export type Card = CreateCardRequest & {
  lastFour: string | null;
  /** Deleted cards are not offered, but their expenses keep them. */
  deleted: boolean;
};

export type CardsResponse = {
  /** Active and deleted ones, in alphabetical order. */
  cards: Card[];
};
