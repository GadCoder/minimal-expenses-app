import * as SecureStore from 'expo-secure-store';

const KEY = 'session-token';

export const readToken = () => SecureStore.getItemAsync(KEY);
export const writeToken = (token: string) => SecureStore.setItemAsync(KEY, token);
export const deleteToken = () => SecureStore.deleteItemAsync(KEY);
