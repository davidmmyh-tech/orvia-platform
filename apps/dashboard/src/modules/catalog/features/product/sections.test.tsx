import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import type { Product, ProductSection } from "../../shared/catalog.service";
import { product, text } from "../../shared/test-fixtures";
import { sectionProblem, sectionValues, toMovedSections, toSections } from "./product.schema";
import { SectionsCard } from "./sections.card";

const AT = "/v1/workspaces/w1/catalog/products/p1";
const words = (value: string, marks?: object[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const p = (...content: object[]) => ({ type: "paragraph", content });
const doc = (...content: object[]) => ({ type: "doc", content });
const care: ProductSection = { id: "s1", title: text("Care", "العناية"), content: { en: doc(p(words("Wash cold."))), ar: null } };
const special: ProductSection = { id: "s2", title: text("Specialties"), content: { en: doc(p(words("Hand-made."))), ar: doc(p(words("مصنوع يدويًا."))) } };

describe("a product's formatted sections: the rules", () => {
  it("opens a stored section as documents, and one nobody can read as empty", () => {
    expect(sectionValues(care)).toEqual({ title: text("Care", "العناية"), content: { en: doc(p(words("Wash cold."))), ar: null } });
    expect(sectionValues({ ...care, content: { en: { nonsense: true }, ar: null } }).content.en).toBeNull();
    expect(sectionValues()).toEqual({ title: text(""), content: { en: null, ar: null } });
  });

  it("needs something written, and names what the format refuses", () => {
    expect(sectionProblem(sectionValues())).toBe("empty");
    expect(sectionProblem({ title: text("Care"), content: { en: doc(p()) as never, ar: null } })).toBe("empty");
    expect(sectionProblem(sectionValues(care))).toBeNull();
    expect(sectionProblem({ title: text(""), content: { en: doc(p(words("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))) as never, ar: null } })).toBe("bad_link");
  });

  it("sends the whole list: the changed section with its documents, the others with none so each keeps its own", () => {
    const edited = { title: text(" Care ", ""), content: { en: doc(p(words("Wash warm."))) as never, ar: doc(p()) as never } };
    expect(toSections([care, special], 0, edited)).toEqual([
      // An emptied language is cleared; what the editor added and the format does not name is not sent.
      { id: "s1", title: text("Care"), content: { en: doc(p(words("Wash warm."))), ar: null } },
      { id: "s2", title: text("Specialties"), content: {} },
    ]);
    expect(toSections([care], 1, edited)[1]).not.toHaveProperty("id");
    // The empty lines the editor keeps at the end are not part of what is written.
    expect(toSections([care], 0, { title: text("Care"), content: { en: doc(p(words("Wash.")), p(), p()) as never, ar: null } })[0]!.content?.en).toEqual(doc(p(words("Wash."))));
    expect(toSections([care, special], 0, null)).toEqual([{ id: "s2", title: text("Specialties"), content: {} }]);
    expect(toMovedSections([care, special], 1, -1).map((section) => section.id)).toEqual(["s2", "s1"]);
  });
});

describe("SectionsCard", () => {
  // The editor asks where the caret is on screen; jsdom lays nothing out, so a range has no boxes there.
  beforeAll(() => {
    Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    document.elementFromPoint = () => null;
  });
  afterEach(() => vi.unstubAllGlobals());

  const show = (shown: () => Product, handlers: Parameters<typeof mockApi>[0]) => {
    const requests = mockApi({ [`GET /v1/workspaces/w1/catalog/products`]: () => ok({ items: [], nextCursor: null }), ...handlers });
    const card = () => <SectionsCard workspaceId="w1" product={shown()} languages={["en", "ar"]} locked={false} leftBytes={null} />;
    const view = renderWithApp(card());
    return { requests, redraw: () => view.rerender(card()) };
  };

  it("says there are none, and refuses a new one with nothing written", async () => {
    show(() => product, {});
    expect(screen.getByText("No sections yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a section" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("toolbar", { name: "Formatting" })).toBeInTheDocument();
    expect(dialog.getByRole("textbox", { name: "Section text in English" })).toHaveAttribute("dir", "ltr");
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Write something in the section first.");
  });

  it("lists sections with their languages, formats one in the editor and sends the whole list", async () => {
    let shown: Product = { ...product, sections: [care, special] };
    const { requests } = show(() => shown, {
      [`PUT ${AT}/sections`]: async (request) => {
        const body = await request.json();
        shown = { ...shown, sections: body.sections.map((section: { id: string; title: ProductSection["title"]; content: Partial<ProductSection["content"]> }) => ({ ...shown.sections.find((one) => one.id === section.id)!, title: section.title, ...(section.content.en !== undefined ? { content: { en: section.content.en, ar: section.content.ar ?? null } } : {}) })) };
        return ok(shown);
      },
    });
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Care");
    expect(within(rows[0]!).getByText("English")).toBeInTheDocument();
    expect(within(rows[0]!).queryByText("Arabic")).not.toBeInTheDocument();
    expect(within(rows[1]!).getByText("Arabic")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit Care" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText("Heading in English")).toHaveValue("Care");
    expect(dialog.getByRole("textbox", { name: "Section text in English" })).toHaveTextContent("Wash cold.");
    // The caret is in the paragraph: one press makes it a heading, and the button says so.
    const heading = dialog.getByRole("button", { name: "Heading" });
    expect(heading).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(heading);
    await waitFor(() => expect(dialog.getByRole("button", { name: "Heading" })).toHaveAttribute("aria-pressed", "true"));
    fireEvent.change(dialog.getByLabelText("Heading in English"), { target: { value: "Care guide" } });
    // The other language's editor is its own, right to left.
    fireEvent.mouseDown(dialog.getByRole("tab", { name: "Arabic" }));
    expect(await dialog.findByRole("textbox", { name: "Section text in Arabic" })).toHaveAttribute("dir", "rtl");
    fireEvent.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(requests.some((request) => request.method === "PUT")).toBe(true));
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({
      sections: [
        { id: "s1", title: text("Care guide", "العناية"), content: { en: doc({ type: "heading", attrs: { level: 2 }, content: [words("Wash cold.")] }), ar: null } },
        { id: "s2", title: text("Specialties"), content: {} },
      ],
    });
  });

  it("moves and removes a section by sending the list again, and says why the API refused", async () => {
    let refuse = true;
    const { requests } = show(() => ({ ...product, sections: [care, special] }), {
      [`PUT ${AT}/sections`]: () =>
        refuse ? { status: 400, body: { errorCode: "validation_failed", message: "validation_failed", requestId: "test-request-1", details: [{ field: "sections.0.content", rule: "not_a_picture" }] } } : ok({ ...product, sections: [special] }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Move Specialties up" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("One of the pictures in this section is no longer in your files.");
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ sections: [{ id: "s2", title: text("Specialties"), content: {} }, { id: "s1", title: text("Care", "العناية"), content: {} }] });
    refuse = false;
    fireEvent.click(screen.getByRole("button", { name: "Remove Care" }));
    await waitFor(() => expect(requests.filter((request) => request.method === "PUT")).toHaveLength(2));
    expect(await requests.filter((request) => request.method === "PUT")[1]!.json()).toEqual({ sections: [{ id: "s2", title: text("Specialties"), content: {} }] });
  });

  it("offers no change on an archived product", () => {
    mockApi({});
    renderWithApp(<SectionsCard workspaceId="w1" product={{ ...product, sections: [care] }} languages={["en"]} locked leftBytes={null} />);
    expect(screen.getByText("Care")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a section" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Care" })).not.toBeInTheDocument();
  });
});
