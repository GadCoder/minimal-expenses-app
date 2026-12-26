import { migrate } from './migrate.js';

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) {
  throw new Error('Set DATABASE_URL before running migrations.');
}
await migrate(DATABASE_URL);
