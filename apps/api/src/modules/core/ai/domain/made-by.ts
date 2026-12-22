/** The model that made an output and the service it ran on, kept with the output so a rating of it can copy them (docs/features/output-feedback.md). */
export interface MadeBy {
  model: string;
  provider: string;
}

/** What an AI run reports, as it is kept with what it made. */
export const madeBy = ({ model, provider }: MadeBy): MadeBy => ({ model, provider });
