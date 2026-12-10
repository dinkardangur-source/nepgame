import React, { lazy } from 'react';

const RELOAD_STORAGE_KEY = 'erot_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Loading chunk')
  );
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    const delays = [0, 350, 900];

    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) {
        await waitMs(delays[attempt]);
      }
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err)) {
          throw err;
        }
      }
    }

    // Clear stale dev service workers if present and perform a single guarded reload
    if (typeof window !== 'undefined' && isDynamicImportError(lastError)) {
      try {
        if ('serviceWorker' in navigator && import.meta.env.DEV) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        const now = Date.now();
        const prevRaw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
        const prev = prevRaw ? Number(prevRaw) : 0;
        if (!Number.isFinite(prev) || now - prev > RELOAD_COOLDOWN_MS) {
          window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        // Ignore storage/SW cleanup failures and fall through to error boundary
      }
    }

    throw lastError;
  });
}
