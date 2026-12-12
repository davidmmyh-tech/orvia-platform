const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id from the path that cannot be a row id answers not_found, like a missing one, before any query. */
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
