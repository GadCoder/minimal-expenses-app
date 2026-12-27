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

/** The fields the owner chooses. An update replaces all of them. */
export type UpdateExpenseRequest = {
  amountCents: number;
  description: string;
  /** A calendar day as YYYY-MM-DD. */
  spentOn: string;
  /**
   * The expense's category, or null for none. Left out, a creation has none and an update keeps
   * the current one.
   */
  categoryId?: string | null;
};

export type CreateExpenseRequest = UpdateExpenseRequest & {
  /** A UUID chosen by the client, so a repeated request creates one expense. */
  id: string;
};

export type Expense = CreateExpenseRequest & {
  categoryId: string | null;
  currency: 'PEN';
  paymentMethod: 'cash';
  createdAt: string;
};

export type MonthExpensesResponse = {
  /** YYYY-MM. */
  month: string;
  totalCents: number;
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
