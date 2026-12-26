// The web session lives in an HttpOnly cookie that JavaScript cannot read.
export const readToken = async (): Promise<string | null> => null;
export const writeToken = async (_token: string): Promise<void> => {};
export const deleteToken = async (): Promise<void> => {};
