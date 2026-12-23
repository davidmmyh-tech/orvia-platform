/** What the home's greeting reads from the person's own clock and name. Pure. */

export type PartOfDay = "morning" | "afternoon" | "evening";

/** Morning until noon, afternoon until 6 pm, evening after (and through the night). */
export function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/** The first word of a person's name, for a greeting. Empty when there is no name. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}
