export const DRAFT_PREFIX = "cygnet-draft-";

type FlushHandler = () => Promise<boolean>;

const flushHandlers = new Set<FlushHandler>();

/**
 * Registers an active editor's flush-if-dirty handler.
 * Returns an unregister function for cleanup.
 */
export function registerPendingSaveHandler(handler: FlushHandler): () => void {
  flushHandlers.add(handler);
  return () => {
    flushHandlers.delete(handler);
  };
}

/**
 * Attempts to flush all registered pending saves.
 * Returns true if all succeeded (or none were dirty), false if any failed.
 */
export async function flushPendingSaves(): Promise<boolean> {
  if (flushHandlers.size === 0) return true;
  const results = await Promise.all(
    Array.from(flushHandlers).map(async (handler) => {
      try {
        return await handler();
      } catch {
        return false;
      }
    })
  );
  return results.every(Boolean);
}

/** Removes all Cygnet page drafts from localStorage. */
export function clearAllDrafts(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(DRAFT_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function removeDraft(pageId: string): void {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${pageId}`);
  } catch {
    // Ignore storage errors
  }
}

export function saveDraft(
  pageId: string,
  title: string,
  content: unknown[]
): void {
  try {
    localStorage.setItem(
      `${DRAFT_PREFIX}${pageId}`,
      JSON.stringify({ title, content })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readDraft(
  pageId: string
): { title: string; content: unknown[] } | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${pageId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: string; content?: unknown[] };
    if (typeof parsed.title === "string" && Array.isArray(parsed.content)) {
      return { title: parsed.title, content: parsed.content };
    }
    return null;
  } catch {
    return null;
  }
}
