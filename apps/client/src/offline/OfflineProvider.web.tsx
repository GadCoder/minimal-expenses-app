import type { ReactNode } from 'react';

// The web app saves straight to the API, so it has neither storage nor synchronization.
export function OfflineProvider({ children }: { children: ReactNode }) {
  return children;
}
