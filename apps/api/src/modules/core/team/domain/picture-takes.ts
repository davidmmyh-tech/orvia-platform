/**
 * The take of a campaign's picture: how its product is seen. Given by code, in turn, so the
 * pictures of one campaign are one family and never the same picture twice (the owner's wish):
 * the look, the colours and the product stay, the angle and what is around the product change.
 * A take never asks for another state of the product (open, worn, poured): the further a model
 * turns a product from its photo, the more of it it invents.
 * docs/features/plan-and-tasks.md, No two pictures alike
 */
export const PICTURE_TAKES = [
  { id: "front", words: "the product alone, seen straight from the front at its own height, with nothing beside it" },
  { id: "angle", words: "the product seen from a three-quarter angle, a little above, turned so that two of its sides show" },
  { id: "place", words: "the product in the place it belongs, with two or three true things of that place near it, none in front of it and none larger than it" },
  { id: "above", words: "the product seen from directly above, resting as it really would, with a few small things laid in order around it" },
  { id: "low", words: "the product seen from low, close to the surface it stands on, with a long shadow from a low light at its side" },
] as const;
export type PictureTake = (typeof PICTURE_TAKES)[number]["id"];

/** The take of the product picture at this place among a campaign's product pictures, from 1. */
export const takeAt = (place: number): (typeof PICTURE_TAKES)[number] => PICTURE_TAKES[(Math.max(1, Math.floor(place)) - 1) % PICTURE_TAKES.length]!;

/** What an image model is told of a picture's take. It stands over the angle the description asks for, and changes nothing of the product. */
export const takeNote = (place: number): string => `The take of this picture, so that it differs from the others of its set: ${takeAt(place).words}. Where the description above asks for another angle or arrangement, this take stands. The product itself is exactly as in its photos.`;
