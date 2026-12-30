/**
 * Which products a campaign's picture shows, and from which photos (docs/features/plan-and-tasks.md,
 * The Designer's pictures). A picture may show one product, several together (a marketplace's
 * offer, a set, a collection), or none. Each product is tied to its own photos, so one is never
 * drawn from another's, and one with no photo is never drawn. Pure.
 */

/** The most products one picture shows together: more than an image model keeps apart. */
export const PICTURE_PRODUCTS_MAX = 5;
/** The most photos one campaign carries: of all its products together. */
export const CAMPAIGN_PHOTOS_MAX = 12;

/** A product in a picture: its name, as the brief lists it or as it was written, and the person's photos of it. No photo: it is not shown. */
export interface PictureProduct {
  name: string | null;
  photos: string[];
}

const keyOf = (name: string): string => name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

interface TaskProducts {
  products?: readonly string[] | null;
  brief?: { pictures?: ReadonlyArray<{ products: readonly PictureProduct[] }> } | null;
}
const inPictures = (task: TaskProducts): PictureProduct[] => (task.brief?.pictures ?? []).flatMap((picture) => picture.products);
const namesOf = (tasks: readonly TaskProducts[]): Set<string> => new Set(tasks.flatMap((task) => [...(task.products ?? []), ...inPictures(task).flatMap(({ name }) => (name ? [name] : []))]).map(keyOf).filter((key) => key !== ""));

/** Whether these tasks are about more than one product: a photo then belongs to the product it is tied to, and to no other. */
export const severalProducts = (tasks: readonly TaskProducts[]): boolean => namesOf(tasks).size > 1;

/** The products these tasks name that no picture has a photo of. A photo tied to no name counts for a single product. */
export function productsWithoutPhoto(tasks: readonly TaskProducts[]): number {
  const names = namesOf(tasks);
  const pictured = tasks.flatMap(inPictures).filter((product) => product.photos.length > 0);
  if (names.size === 1 && pictured.length > 0) return 0;
  const shown = new Set(pictured.flatMap(({ name }) => (name ? [keyOf(name)] : [])));
  return [...names].filter((name) => !shown.has(name)).length;
}

/**
 * The pictures of a campaign about one product, with its photos on those that do not say which
 * they are drawn from: every one of them when none says, else only those that name the product.
 * With several products nothing is filled in: a photo could be another product's.
 */
export function withOnlyProduct<T extends { products: PictureProduct[] }>(pictures: readonly T[], photos: readonly string[], name: string | null): T[] {
  if (photos.length === 0) return [...pictures];
  const tied = pictures.some((picture) => picture.products.some((product) => product.photos.length > 0));
  return pictures.map((picture) => {
    if (picture.products.length === 0) return tied ? picture : { ...picture, products: [{ name, photos: [...photos] }] };
    return { ...picture, products: picture.products.map((product) => (product.photos.length > 0 ? product : { ...product, photos: [...photos] })) };
  });
}

/** What one picture is drawn from: the photos in the order they are sent, how many each product has among them, and the products left out. */
export interface PictureSource {
  photos: string[];
  shown: PictureProduct[];
  left: PictureProduct[];
}

/**
 * The photos a picture is drawn from, at most `most`: one of each product first, so that none is
 * lost to another's second photo, then the others in turn. `there`: the photos that can still be
 * read. A product with none, or with no room for one, is left out.
 */
export function pictureSource(products: readonly PictureProduct[], there: ReadonlySet<string>, most: number): PictureSource {
  const has = products.map((product) => product.photos.filter((id) => there.has(id)));
  const given = has.map((): string[] => []);
  const taken = new Set<string>();
  for (let turn = 0; turn < Math.max(0, ...has.map((photos) => photos.length)); turn += 1) {
    for (const [index, photos] of has.entries()) {
      const id = photos[turn];
      if (id === undefined) continue;
      // One photo that shows two products is sent once, and is the reference of both.
      if (!taken.has(id) && taken.size >= most) continue;
      taken.add(id);
      given[index]!.push(id);
    }
  }
  const shown = products.flatMap((product, index) => (given[index]!.length > 0 ? [{ name: product.name, photos: given[index]! }] : []));
  return { photos: [...new Set(shown.flatMap((product) => product.photos))], shown, left: products.filter((_, index) => given[index]!.length === 0) };
}

const placesOf = (photos: readonly string[], all: readonly string[]): string => {
  const places = photos.map((id) => all.indexOf(id) + 1);
  return places.length === 1 ? `photo ${String(places[0])}` : `photos ${places.join(", ")}`;
};

/** Sent to the image model with a picture of several products: which photo is which product, and that each stays itself. Empty for one. */
export function togetherRule({ photos, shown }: PictureSource): string {
  if (shown.length < 2) return "";
  return [
    `The photos given show ${String(shown.length)} different products: ${shown.map((product, index) => `product ${String(index + 1)} is in ${placesOf(product.photos, photos)}`).join("; ")}.`,
    `Show all ${String(shown.length)} together in this one picture, each whole and easy to see, in believable sizes beside one another. Each is exactly as its own photo shows it: its shape, proportions, colours, label and details. Never mix two of them into one, never give one the look of another, and add no other product.`,
  ].join(" ");
}

/** What the Designer is told a decided picture shows: `all` are the photos it is shown, by their place. */
export function shownNote({ shown, left }: PictureSource, all: readonly string[]): string {
  const named = left.flatMap(({ name }) => (name ? [name] : []));
  const without = named.length > 0 ? ` | not shown, there is no photo to draw it from: ${named.join(", ")}` : "";
  if (shown.length === 0) return `${without} | no product: a generic picture`;
  if (shown.length === 1) return `${shown[0]!.name ? ` | product: ${shown[0]!.name} (${placesOf(shown[0]!.photos, all)})` : ` | the product in ${placesOf(shown[0]!.photos, all)}`}${without}`;
  return ` | these products together: ${shown.map((product, index) => `product ${String(index + 1)}, ${product.name ? `${product.name} ` : ""}(${placesOf(product.photos, all)})`).join("; ")}${without}`;
}
