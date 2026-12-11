import type { KeysOf } from "../messages";
import { mergeMessages } from "../messages";
import { commonMessages } from "./common";
import { errorMessages } from "./errors";
import { validationMessages } from "./validation";
import { uiMessages } from "./ui";

export { commonMessages } from "./common";
export { errorMessages, errorMessageKey, type ErrorKey } from "./errors";
export { validationMessages, type ValidationKey } from "./validation";
export { uiMessages } from "./ui";

/** What every app gets without asking: common words, API error text and form validation text, and the shared components' text. */
export const sharedMessages = mergeMessages(
  commonMessages,
  errorMessages,
  validationMessages,
  uiMessages,
);

export type SharedKey = KeysOf<typeof sharedMessages>;
