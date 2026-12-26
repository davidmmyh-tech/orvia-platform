/**
 * No model draws words (decided 2026-12-26; docs/features/ai-media.md, Words on a picture): letters
 * drawn by an image model come out misspelt, and a price or an offer among them would be made up.
 * What is written on a picture is put on it afterwards, by plain image work, from one closed list
 * (core/team, put-on-rules.ts). Pure.
 */

/** Sent with every picture an image model is asked for (MediaRunner), after what it is asked to draw. */
export const PICTURE_WORDS_RULE =
  "Draw no words, letters or numbers anywhere in the picture: no caption, title, sign, label, price, logo or watermark, in any language. The one exception is what is really printed on the product itself in its reference photo, when one was given: keep exactly that as the photo shows it, and add nothing to it.";

/** What an image model is asked, with the rule after it. */
export const withoutWords = (prompt: string): string => `${prompt.trim()}\n${PICTURE_WORDS_RULE}`;

/**
 * Said to whoever writes what an image model draws (the Designer, for a campaign and for product
 * shots; the Videographer, for a scene's still): the same rule, and what becomes of words asked for.
 */
export const WRITES_NO_WORDS =
  "No picture has words, letters or numbers drawn in it: never ask for any, never quote any, and describe no subject that needs them (a sign, a poster, a screen, a page). What is printed on a product in its photo stays as it is, and you never write it out. Words, prices and facts that belong on a picture are put on it afterwards from the business's own data. When the task or the person asks for words on a picture, describe the picture without them, and say in a note before the first one that no words were drawn: a line of words is chosen for the picture with the work, before it is made.";
