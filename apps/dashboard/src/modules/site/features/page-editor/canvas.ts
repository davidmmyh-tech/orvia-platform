/**
 * The page editor's canvas (sites/custom-pages.md): the one file that knows GrapesJS. The library
 * holds the page and draws it in a frame, takes typing, drags and undo; every panel, button and
 * word around it is the dashboard's own. Loaded only with the editor. It asks nothing of any
 * other site: its usage reports and its icon font are switched off.
 */
import grapesjs, { type Component, type Editor } from "grapesjs";
import "grapesjs/dist/css/grapes.min.css";
import "./canvas.css";
import { readCanvasCss } from "./canvas-css";
import { type ElementInfo, kindOf } from "./element-rules";

export interface CanvasContent {
  html: string;
  css: string;
}
/** What a live block shows in the canvas in place of the store's own data. */
export interface StandIn {
  title: string;
  note: string;
  /** Cards drawn beside each other, for a block that shows several products. */
  cards?: number;
  picture?: string | null;
}
export interface CanvasOptions extends CanvasContent {
  container: HTMLElement;
  direction: "ltr" | "rtl";
  language: string;
  /** The look of the frame's own document. */
  look: string;
  standIn: (attributes: Readonly<Record<string, string>>) => StandIn;
  pictureUrl: (fileId: string) => string;
  onReady: () => void;
  onChange: (content: CanvasContent) => void;
  onSelect: (element: ElementInfo | null) => void;
  onHistory: (can: { undo: boolean; redo: boolean }) => void;
  /** Words are being typed in the canvas, or no longer. */
  onTyping: (typing: boolean) => void;
  onAskPicture: () => void;
}
export type TextAction = "bold" | "italic" | "link";
export type Device = "desktop" | "phone";
export type Canvas = ReturnType<typeof createCanvas>;

const EMPTY_PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect width="800" height="600" fill="#8883"/><path d="M320 360l60-80 50 60 30-34 50 54z" fill="#8889"/><circle cx="450" cy="250" r="22" fill="#8889"/></svg>')}`;

const attributesOf = (component: Component): Record<string, string> =>
  Object.fromEntries(
    Object.entries(component.getAttributes({ noClass: true, noStyle: true }))
      .filter(([name]) => name !== "id")
      .map(([name, value]) => [name, String(value)]),
  );

function infoOf(component: Component): ElementInfo {
  const tag = String(component.get("tagName") ?? "div").toLowerCase();
  const attributes = attributesOf(component);
  const classes = component.getClasses() as string[];
  const parent = component.parent();
  const count = parent?.components().length ?? 0;
  const el = component.getEl();
  return {
    align: el ? el.ownerDocument.defaultView?.getComputedStyle(el).textAlign : undefined,
    id: component.cid,
    kind: kindOf(tag, classes, attributes),
    tag,
    attributes,
    classes,
    style: Object.fromEntries(
      Object.entries(component.getStyle()).map(([name, value]) => [name, String(value)]),
    ),
    canMoveUp: component.index() > 0,
    canMoveDown: component.index() < count - 1,
    hasParent: Boolean(parent?.parent()),
  };
}

/** A block's stand-in, drawn with the store's look. Text only ever goes in as text. */
function drawStandIn(el: HTMLElement, { title, note, cards = 0, picture }: StandIn): void {
  const make = (tag: string, style: string, text = ""): HTMLElement => {
    const made = el.ownerDocument.createElement(tag);
    made.style.cssText = style;
    made.textContent = text;
    return made;
  };
  const line = "1px solid color-mix(in srgb,var(--s-ink) 14%,var(--s-bg))";
  const box = make(
    "div",
    `border:${line};border-radius:var(--s-radius);padding:1rem;background:color-mix(in srgb,var(--s-ink) 4%,var(--s-bg));color:var(--s-ink);display:grid;gap:.75rem`,
  );
  if (picture) {
    const shown = make(
      "img",
      "width:100%;max-width:16rem;aspect-ratio:1;object-fit:cover;border-radius:var(--s-radius)",
    ) as HTMLImageElement;
    shown.src = picture;
    shown.alt = "";
    box.append(shown);
  }
  if (cards > 0) {
    const row = make(
      "div",
      "display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(8rem,1fr))",
    );
    for (let at = 0; at < cards; at += 1)
      row.append(
        make(
          "div",
          `aspect-ratio:1;border-radius:var(--s-radius);background:color-mix(in srgb,var(--s-ink) 10%,var(--s-bg))`,
        ),
      );
    box.append(row);
  }
  const words = make("div", "");
  words.append(
    make("div", "font-weight:600", title),
    make("div", "font-size:.875rem;color:color-mix(in srgb,var(--s-ink) 65%,var(--s-bg))", note),
  );
  box.append(words);
  el.replaceChildren(box);
}

/** A view drawn again when its element's attributes change. */
function drawAgain(
  this: { listenTo: (on: Component, events: string, run: () => void) => void; render: () => void },
  { model }: { model: Component },
): void {
  this.listenTo(model, "change:attributes", () => this.render());
}

export function createCanvas(options: CanvasOptions) {
  const editor: Editor = grapesjs.init({
    container: options.container,
    height: "100%",
    width: "auto",
    telemetry: false,
    cssIcons: "",
    storageManager: false,
    avoidInlineStyle: true,
    showToolbar: false,
    showOffsets: false,
    multipleSelection: false,
    keepUnusedStyles: true,
    jsInHtml: false,
    panels: { defaults: [] },
    blockManager: { custom: true, blocks: [] },
    styleManager: { custom: true },
    selectorManager: { custom: true },
    traitManager: { custom: true },
    layerManager: { custom: true },
    assetManager: { custom: true },
    richTextEditor: { custom: true },
    deviceManager: {
      devices: [
        { id: "desktop", name: "desktop", width: "" },
        { id: "phone", name: "phone", width: "390px" },
      ],
    },
    parser: {
      parserCss: readCanvasCss,
      optionsHtml: { allowScripts: false, allowUnsafeAttr: false, allowUnsafeAttrValue: false },
    },
    canvasCss: options.look,
  } as Parameters<typeof grapesjs.init>[0]);

  editor.Components.addType("cp-block", {
    isComponent: (el: HTMLElement) => Boolean(el.hasAttribute?.("data-block")),
    model: { defaults: { droppable: false, editable: false, highlightable: true } },
    view: {
      init: drawAgain,
      onRender({ el, model }: { el: HTMLElement; model: Component }) {
        drawStandIn(el, options.standIn(attributesOf(model)));
      },
    },
  } as never);
  editor.Components.addType("cp-picture", {
    isComponent: (el: HTMLElement) => el.tagName === "IMG",
    model: { defaults: { tagName: "img", void: true, droppable: false, editable: false } },
    view: {
      tagName: "img",
      events: { dblclick: "ask" },
      ask: () => options.onAskPicture(),
      init: drawAgain,
      onRender({ el, model }: { el: HTMLImageElement; model: Component }) {
        const file = attributesOf(model)["data-file"];
        el.src = file ? options.pictureUrl(file) : EMPTY_PICTURE;
      },
    },
  } as never);
  // An answer is written with its question open; on the page it opens when it is pressed.
  editor.Components.addType("cp-details", {
    isComponent: (el: HTMLElement) => el.tagName === "DETAILS",
    model: { defaults: { tagName: "details" } },
    view: {
      onRender({ el }: { el: HTMLDetailsElement }) {
        el.open = true;
        el.addEventListener("toggle", () => (el.open = true));
      },
    },
  } as never);

  const wrapper = () => editor.getWrapper()!;
  const selected = () => editor.getSelected() ?? null;
  const content = (): CanvasContent => ({
    html: wrapper().getInnerHTML(),
    css: editor.getCss({ avoidProtected: true, keepUnusedStyles: true }) ?? "",
  });
  let last = "";
  let loaded = false;
  const tell = () => {
    if (!loaded) return;
    const now = content();
    const written = `${now.html}\n${now.css}`;
    if (written !== last) {
      last = written;
      options.onChange(now);
    }
    options.onHistory({ undo: editor.UndoManager.hasUndo(), redo: editor.UndoManager.hasRedo() });
  };
  const showSelected = () => {
    const component = selected();
    options.onSelect(component && component !== wrapper() ? infoOf(component) : null);
  };

  editor.on("load", () => {
    wrapper().addClass("custom-page");
    editor.setComponents(options.html);
    wrapper().addClass("custom-page");
    editor.setStyle(options.css);
    const page = editor.Canvas.getDocument();
    if (page)
      Object.assign(page.documentElement, { lang: options.language, dir: options.direction });
    const now = content();
    last = `${now.html}\n${now.css}`;
    editor.UndoManager.clear();
    loaded = true;
    options.onHistory({ undo: false, redo: false });
    options.onReady();
  });
  editor.on("update", tell);
  editor.on("component:selected component:deselected", showSelected);
  editor.on("undo redo component:drag:end", () => {
    showSelected();
    tell();
  });
  editor.on("rte:enable", () => options.onTyping(true));
  editor.on("rte:disable", () => {
    options.onTyping(false);
    tell();
  });

  /** After a change made from a panel: the panel and the page's owner both hear of it. */
  const changed = () => {
    showSelected();
    tell();
  };
  /** The section the chosen element is in: something new goes after it, or at the end. */
  const nextPlace = (): number => {
    let component = selected();
    while (component?.parent() && component.parent() !== wrapper())
      component = component.parent() ?? null;
    return component && component !== wrapper()
      ? component.index() + 1
      : wrapper().components().length;
  };

  return {
    /** Adds a section, or a block or element in a section of its own unless a box is chosen that can hold it. */
    add(html: string) {
      const target = selected();
      const inside =
        target &&
        target !== wrapper() &&
        !/^<section/.test(html) &&
        ["div", "section"].includes(String(target.get("tagName"))) &&
        !("data-block" in target.getAttributes());
      const [made] = inside
        ? target.append(html)
        : wrapper().append(/^<section/.test(html) ? html : `<section>${html}</section>`, {
            at: nextPlace(),
          });
      if (made) {
        const shown = !inside && !/^<section/.test(html) ? (made.components().at(0) ?? made) : made;
        editor.select(shown);
        editor.Canvas.scrollTo(shown, { behavior: "smooth", block: "nearest" });
      }
      changed();
    },
    dragStart: (html: string, event: Event) =>
      editor.Blocks.startDrag(editor.Blocks.add("cp-dragged", { label: "", content: html }), event),
    dragEnd: () => editor.Blocks.endDrag(false),
    setAttribute(name: string, value: string | null) {
      const component = selected();
      if (value === null) component?.removeAttributes(name);
      else component?.addAttributes({ [name]: value });
      changed();
    },
    setAttributes(values: Record<string, string>) {
      selected()?.addAttributes(values);
      changed();
    },
    setStyle(property: string, value: string | null) {
      const component = selected();
      if (value === null) component?.removeStyle(property);
      else component?.addStyle({ [property]: value });
      changed();
    },
    /** One class out of a set: the others of the set go. */
    setClass(all: readonly string[], value: string | null) {
      const component = selected();
      for (const name of all) component?.removeClass(name);
      if (value) component?.addClass(value);
      changed();
    },
    setTag(tag: string) {
      selected()?.set("tagName", tag);
      changed();
    },
    setText(text: string) {
      const component = selected();
      // As text, whatever is typed: nothing here is read as markup.
      component?.components([
        { type: "textnode", content: text.replaceAll("&", "&amp;").replaceAll("<", "&lt;") },
      ]);
      changed();
    },
    textOf: () => selected()?.getEl()?.textContent ?? "",
    move(by: -1 | 1) {
      const component = selected();
      const parent = component?.parent();
      // Its place is counted with itself still in the list, so one later is two further on.
      if (component && parent)
        component.move(parent, { at: component.index() + (by === 1 ? 2 : -1) });
      changed();
    },
    copy() {
      const component = selected();
      const parent = component?.parent();
      if (component && parent) {
        const [made] = parent.append(component.clone(), { at: component.index() + 1 });
        if (made) editor.select(made);
      }
      changed();
    },
    remove() {
      const component = selected();
      editor.select();
      component?.remove();
      changed();
    },
    up() {
      const parent = selected()?.parent();
      if (parent && parent !== wrapper()) editor.select(parent);
    },
    unselect: () => editor.select(),
    undo: () => editor.UndoManager.undo(),
    redo: () => editor.UndoManager.redo(),
    text: (action: TextAction) => editor.RichTextEditor.run(action),
    device: (device: Device) => editor.setDevice(device),
    /** The blocks' stand-ins again, once what they name has been read. */
    refresh: () =>
      wrapper()
        .findType("cp-block")
        .forEach((component) => component.getView()?.render()),
    destroy: () => editor.destroy(),
  };
}
