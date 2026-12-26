/**
 * What the page editor lets a person change on each kind of element (sites/custom-pages.md): a few
 * choices, every one of them in the store's own look. Pure. The API's cleaner has the last word.
 */

export const ELEMENT_KINDS = [
  "section",
  "heading",
  "text",
  "button",
  "link",
  "picture",
  "block",
  "box",
] as const;
export type ElementKind = (typeof ELEMENT_KINDS)[number];

/** What the canvas says about the chosen element. */
export interface ElementInfo {
  /** A new one for each element, so a panel starts again with it. */
  id: string;
  kind: ElementKind;
  tag: string;
  attributes: Readonly<Record<string, string>>;
  classes: readonly string[];
  style: Readonly<Record<string, string>>;
  /** How its words are placed on the page, its own or from what is around it. */
  align?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  hasParent: boolean;
}

/** The API renames a page's classes with `cp-` where they lack it, so the template's own names stay as they are. */
export const BUTTON_CLASS = "cp-btn";

export function kindOf(
  tag: string,
  classes: readonly string[],
  attributes: Readonly<Record<string, string>>,
): ElementKind {
  if ("data-block" in attributes) return "block";
  if (tag === "img") return "picture";
  if (tag === "a") return classes.includes(BUTTON_CLASS) ? "button" : "link";
  if (tag === "section") return "section";
  if (/^h[1-4]$/.test(tag)) return "heading";
  return ["p", "ul", "ol", "li", "blockquote", "summary", "span", "td", "th"].includes(tag)
    ? "text"
    : "box";
}

/** One choice: what picking it sets. A style is one property; a look is one class out of a set. */
export type Choice =
  { value: string; style: string | null } | { value: string; className: string | null };
export interface Control {
  key: "level" | "align" | "size" | "color" | "ground" | "space" | "width" | "look";
  /** The property the choices set, or null when they are classes or the element's own name. */
  property: string | null;
  choices: Choice[];
}

const styles = (
  key: Control["key"],
  property: string,
  choices: Record<string, string | null>,
): Control => ({
  key,
  property,
  choices: Object.entries(choices).map(([value, style]) => ({ value, style })),
});
const classes = (key: Control["key"], choices: Record<string, string | null>): Control => ({
  key,
  property: null,
  choices: Object.entries(choices).map(([value, className]) => ({ value, className })),
});

const LEVEL = classes("level", { h1: null, h2: null, h3: null });
const ALIGN = styles("align", "text-align", { start: "start", center: "center", end: "end" });
const COLOR = styles("color", "color", {
  ink: null,
  main: "var(--s-main)",
  accent: "var(--s-accent)",
});
const CONTROLS: Record<ElementKind, Control[]> = {
  section: [
    classes("ground", { plain: null, soft: "cp-soft", strong: "cp-strong" }),
    ALIGN,
    styles("space", "padding-block", { small: "1.5rem", normal: null, large: "8rem" }),
  ],
  heading: [
    LEVEL,
    ALIGN,
    styles("size", "font-size", {
      small: "1.25rem",
      normal: null,
      large: "clamp(2.5rem, 7vw, 4.5rem)",
    }),
    COLOR,
  ],
  text: [
    ALIGN,
    styles("size", "font-size", { small: "0.875rem", normal: null, large: "1.25rem" }),
    COLOR,
  ],
  button: [classes("look", { filled: null, line: "cp-btn-line" })],
  link: [],
  picture: [styles("width", "width", { small: "40%", medium: "70%", normal: null })],
  block: [],
  box: [ALIGN],
};
export const controlsFor = (kind: ElementKind): Control[] => CONTROLS[kind];

/** Which choice an element has now. A style nobody here offers (the Web designer's own) shows as none chosen. */
export function chosen(
  control: Control,
  element: Pick<ElementInfo, "tag" | "classes" | "style" | "align">,
): string {
  if (control.key === "level")
    return control.choices.some(({ value }) => value === element.tag) ? element.tag : "";
  if (control.property === null) {
    const worn = control.choices.find(
      (choice) =>
        "className" in choice &&
        choice.className !== null &&
        element.classes.includes(choice.className),
    );
    return (
      (worn ?? control.choices.find((choice) => "className" in choice && choice.className === null))
        ?.value ?? ""
    );
  }
  // Spaces are written differently by a browser: the same value either way.
  const plain = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, "");
  // A place not set on the element itself comes from its section.
  const now = plain(
    element.style[control.property] ??
      (control.key === "align" ? (element.align ?? "start") : null),
  );
  return (
    control.choices.find((choice) => "style" in choice && plain(choice.style) === now)?.value ?? ""
  );
}

/** A video's address as a person pastes it, as the page keeps it; null for one the store cannot play. */
export function readVideo(address: string): { host: "youtube" | "vimeo"; video: string } | null {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|player)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const youtube =
    host === "youtu.be"
      ? parts[0]
      : host === "youtube.com" || host === "youtube-nocookie.com"
        ? (url.searchParams.get("v") ??
          (["embed", "shorts", "live"].includes(parts[0] ?? "") ? parts[1] : undefined))
        : undefined;
  if (youtube && /^[\w-]{11}$/.test(youtube)) return { host: "youtube", video: youtube };
  const vimeo =
    host === "vimeo.com" ? parts.filter((part) => /^\d{6,12}$/.test(part)).at(-1) : undefined;
  return vimeo ? { host: "vimeo", video: vimeo } : null;
}
export const videoAddress = (host: string | undefined, video: string | undefined): string =>
  !video
    ? ""
    : host === "vimeo"
      ? `https://vimeo.com/${video}`
      : `https://www.youtube.com/watch?v=${video}`;

/** The live blocks a person can add beside the template's sections, as a page holds them. */
export const BLOCKS = ["product", "buy", "products", "discount", "chat", "video"] as const;
export type BlockName = (typeof BLOCKS)[number];
export const isBlockName = (name: string | undefined): name is BlockName =>
  (BLOCKS as readonly string[]).includes(name ?? "");
export const PRODUCT_COUNTS = [2, 3, 4, 6, 8, 12] as const;
export const blockHtml = (name: BlockName): string =>
  name === "products"
    ? '<div data-block="products" data-count="4"></div>'
    : `<div data-block="${name}"></div>`;

/** Whether a block still waits for the person to choose what it shows: it is not kept until then. */
export function isBlockEmpty(attributes: Readonly<Record<string, string>>): boolean {
  const kind = attributes["data-block"];
  if (kind === "product" || kind === "buy") return !attributes["data-product"];
  if (kind === "discount") return !attributes["data-discount"];
  // A video is one of the workspace's own (its file) or another host's (its id there).
  return kind === "video" && !attributes["data-video"] && !attributes["data-file"];
}
