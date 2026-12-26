import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { text } from 'node:stream/consumers';

import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './modules/access/password.js';

// Prompts go to stderr, so stdout only carries the resulting line.
async function promptTwice(): Promise<[string, string]> {
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const terminal = createInterface({ input: process.stdin, output: muted, terminal: true, historySize: 0 });
  const cancel = new AbortController();
  terminal.on('SIGINT', () => cancel.abort());
  terminal.on('close', () => cancel.abort());

  const ask = async (prompt: string) => {
    process.stderr.write(prompt);
    const answer = await terminal.question('', { signal: cancel.signal });
    process.stderr.write('\n');
    return answer;
  };

  try {
    return [await ask('Password: '), await ask('Confirm password: ')];
  } finally {
    terminal.close();
  }
}

async function readPassword(): Promise<string> {
  if (process.argv.length > 2) {
    throw new Error('Do not pass the password as an argument. Run the command and type it, or pipe it.');
  }
  if (!process.stdin.isTTY) {
    return (await text(process.stdin)).replace(/\r?\n$/, '');
  }
  const [password, confirmation] = await promptTwice();
  if (password !== confirmation) {
    throw new Error('The passwords do not match.');
  }
  return password;
}

try {
  const password = await readPassword();
  if (/[\r\n]/.test(password)) {
    throw new Error('The password must be a single line.');
  }
  const length = [...password].length;
  if (length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`Use between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`);
  }
  console.log(`OWNER_PASSWORD_HASH=${await hashPassword(password)}`);
} catch (error) {
  const cancelled = error instanceof Error && error.name === 'AbortError';
  console.error(cancelled ? '\nCancelled.' : (error as Error).message);
  process.exitCode = 1;
}
