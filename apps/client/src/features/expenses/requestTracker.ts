/** Tells which response is still the newest one for its key, so late ones are ignored. */
export function createRequestTracker() {
  const latest = new Map<string, number>();
  let sequence = 0;

  return {
    /** Registers a request. The result is false once a newer one starts or all are outdated. */
    start(key: string): () => boolean {
      const request = ++sequence;
      latest.set(key, request);
      return () => latest.get(key) === request;
    },
    has: (key: string) => latest.has(key),
    /** Outdates every request made so far. */
    outdateAll() {
      for (const key of latest.keys()) latest.set(key, ++sequence);
    },
  };
}
