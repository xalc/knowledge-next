type LocalDraftStorage = Pick<Storage, "length" | "key" | "getItem">;

const FIXED_DRAFT_KEYS = ["ttcontent-json", "ttmeta-json"] as const;

function parseStoredValue(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

export function collectLegacyDraft(storage: LocalDraftStorage): Record<string, unknown> {
  const keys = new Set<string>(FIXED_DRAFT_KEYS);
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith("draft:")) keys.add(key);
  }

  const draft: Record<string, unknown> = {};
  for (const key of keys) {
    const raw = storage.getItem(key);
    if (raw !== null) draft[key] = parseStoredValue(raw);
  }
  return draft;
}
