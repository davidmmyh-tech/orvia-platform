/**
 * Form drafts in localStorage: what someone typed survives a refresh, a close or a cancel.
 * Opt-in per form (`useAppForm({ draftKey })`). Forms with passwords or tokens leave it off,
 * and as a safety net a sensitive-looking field is never written, whichever form asks.
 * Pure storage: no React.
 */

/** localStorage is per origin, so the dashboard and admin never see each other's drafts. */
const PREFIX = "orvistra-draft:";

/** Field names never stored in a draft, at any depth. */
const SENSITIVE = /password|passcode|token|secret|confirm|otp|pin$/i;

type Values = Record<string, unknown>;

const storage = () => (typeof window === "undefined" ? null : window.localStorage);

/** A copy without sensitive fields. */
export function withoutSensitive(values: Values): Values {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([name]) => !SENSITIVE.test(name))
      .map(([name, value]) =>
        value && typeof value === "object" && !Array.isArray(value) ? [name, withoutSensitive(value as Values)] : [name, value],
      ),
  );
}

/** Comparable form of the storable values, to tell "still the defaults" from "changed". */
export function draftSnapshot(values: Values): string {
  return JSON.stringify(withoutSensitive(values));
}

export function readFormDraft(key: string): Values | undefined {
  const raw = storage()?.getItem(PREFIX + key);
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? withoutSensitive(parsed as Values) : undefined;
  } catch {
    return undefined;
  }
}

export function writeFormDraft(key: string, values: Values): void {
  storage()?.setItem(PREFIX + key, draftSnapshot(values));
}

export function removeFormDraft(key: string): void {
  storage()?.removeItem(PREFIX + key);
}
