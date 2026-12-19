/** A list's place, by a time and an id (newest first): what `nextCursor` holds. Pure. */
export interface ListCursor {
  at: Date;
  id: string;
}

export const encodeCursor = (at: Date, id: string): string => Buffer.from(`${at.toISOString()}|${id}`).toString("base64url");

/** Null for a text that is no cursor: the list then starts from the top. */
export function decodeCursor(cursor: string | undefined): ListCursor | null {
  if (!cursor) return null;
  const [time, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const at = new Date(time ?? "");
  return id && /^[0-9a-f-]{36}$/i.test(id) && !Number.isNaN(at.getTime()) ? { at, id } : null;
}
