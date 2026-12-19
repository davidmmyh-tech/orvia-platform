import { isRichLink, type RichText } from "@orvistra/templates";
import { cn } from "@orvistra/ui/lib/utils";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, Node, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, type LucideIcon, Table2 } from "lucide-react";
import { useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import { RICH_TEXT_CLASS } from "@/lib/rich-text";

/**
 * A picture in a section: one of the workspace's files, by its id (the document never holds an
 * address). The editor draws it from the file; a pasted picture from elsewhere has no id and is
 * not taken.
 */
const Picture = Node.create<{ src: (fileId: string) => string }>({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addOptions: () => ({ src: () => "" }),
  addAttributes: () => ({ fileId: { default: null }, alt: { default: "" } }),
  parseHTML: () => [{ tag: "img[data-file-id]", getAttrs: (element) => ({ fileId: element.getAttribute("data-file-id"), alt: element.getAttribute("alt") ?? "" }) }],
  renderHTML({ node }) {
    const fileId = String(node.attrs.fileId);
    return ["img", { "data-file-id": fileId, alt: String(node.attrs.alt), src: this.options.src(fileId) }];
  },
});

/**
 * The editor of one formatted section, in one language (commerce/catalog.md, Formatted sections).
 * It offers exactly what the format takes: two heading levels, bold, italic, lists, links, tables
 * and pictures of the workspace; nothing has a colour, size or font of its own. What it holds is
 * the document itself (`onChange`), the shape `readRichText` reads. UI only.
 */
export function SectionEditor({ workspaceId, label, dir, value, onChange, leftBytes }: { workspaceId: string; label: string; dir: "ltr" | "rtl"; value: RichText | null; onChange: (doc: RichText) => void; leftBytes: number | null }) {
  const { t } = useT();
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState("");
  const [choosing, setChoosing] = useState(false);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        blockquote: false,
        code: false,
        codeBlock: false,
        strike: false,
        underline: false,
        horizontalRule: false,
        heading: { levels: [2, 3] },
        // A link is https, mail, a phone or a path of the store: the same rule the API checks with.
        link: { openOnClick: false, autolink: false, isAllowedUri: (url) => isRichLink(url) },
      }),
      TableKit.configure({ table: { resizable: false } }),
      Picture.configure({ src: (fileId) => fileUrl(workspaceId, { id: fileId, hasThumbnail: false }) }),
    ],
    content: value ?? undefined,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, dir, class: cn(RICH_TEXT_CLASS, "min-h-40 px-3 py-2 outline-none [&_img]:max-h-64 [&_img]:rounded-lg [&_td]:border [&_th]:border [&_td]:min-w-16 [&_th]:min-w-16") } },
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as RichText),
    // The toolbar shows what the caret is in, so it follows every change.
    shouldRerenderOnTransaction: true,
  });
  if (!editor) return null;

  const inTable = editor.isActive("table");
  const tool = (name: string, Icon: LucideIcon, active: boolean, run: () => void) => (
    <Tooltip key={name}>
      <TooltipTrigger asChild>
        <Button type="button" variant={active ? "secondary" : "ghost"} size="icon-sm" aria-label={name} aria-pressed={active} onClick={run}>
          <Icon aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
  const openLink = () => {
    setHref(String(editor.getAttributes("link").href ?? ""));
    setLinking(true);
  };
  const badLink = href.trim() !== "" && !isRichLink(href.trim());
  const applyLink = () => {
    const to = href.trim();
    if (to === "") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (isRichLink(to)) editor.chain().focus().extendMarkRange("link").setLink({ href: to }).run();
    else return;
    setLinking(false);
  };

  return (
    <div className="rounded-lg border border-border focus-within:border-primary">
      <div role="toolbar" aria-label={t("catalog.editor.toolbar")} className="flex flex-wrap items-center gap-1 border-b border-border p-1">
        {tool(t("catalog.editor.bold"), Bold, editor.isActive("bold"), () => editor.chain().focus().toggleBold().run())}
        {tool(t("catalog.editor.italic"), Italic, editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run())}
        {tool(t("catalog.editor.heading"), Heading2, editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
        {tool(t("catalog.editor.subheading"), Heading3, editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run())}
        {tool(t("catalog.editor.bullets"), List, editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run())}
        {tool(t("catalog.editor.numbers"), ListOrdered, editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run())}
        {tool(t("catalog.editor.link"), Link2, editor.isActive("link") || linking, () => (linking ? setLinking(false) : openLink()))}
        {tool(t("catalog.editor.table"), Table2, inTable, () => editor.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run())}
        {tool(t("catalog.editor.picture"), ImagePlus, false, () => setChoosing(true))}
      </div>
      {linking && (
        <div className="space-y-1 border-b border-border p-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              dir="ltr"
              inputMode="url"
              aria-label={t("catalog.editor.link.address")}
              aria-invalid={badLink || undefined}
              placeholder="https://"
              className="w-72"
              value={href}
              onChange={(event) => setHref(event.target.value)}
              onKeyDown={(event) => {
                // Enter applies the link; it must not send the form around the editor.
                if (event.key !== "Enter") return;
                event.preventDefault();
                applyLink();
              }}
            />
            <Button type="button" variant="outline" size="sm" onClick={applyLink}>
              {t("catalog.editor.link.apply")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setLinking(false)}>
              {t("common.cancel")}
            </Button>
          </div>
          <p role={badLink ? "alert" : undefined} className={cn("text-[13px]", badLink ? "font-semibold text-error" : "text-muted-foreground")}>
            {t(badLink ? "catalog.problem.document.bad_link" : "catalog.editor.link.hint")}
          </p>
        </div>
      )}
      {/* A table's own tools appear only while the caret is in one, on their own row so the toolbar does not shift. */}
      {inTable && (
        <div role="toolbar" aria-label={t("catalog.editor.table.tools")} className="flex flex-wrap items-center gap-1 border-b border-border p-1">
          {(
            [
              ["catalog.editor.table.addRow", () => editor.chain().focus().addRowAfter().run()],
              ["catalog.editor.table.addColumn", () => editor.chain().focus().addColumnAfter().run()],
              ["catalog.editor.table.removeRow", () => editor.chain().focus().deleteRow().run()],
              ["catalog.editor.table.removeColumn", () => editor.chain().focus().deleteColumn().run()],
              ["catalog.editor.table.remove", () => editor.chain().focus().deleteTable().run()],
            ] as const
          ).map(([key, run]) => (
            <Button key={key} type="button" variant="ghost" size="sm" onClick={run}>
              {t(key)}
            </Button>
          ))}
        </div>
      )}
      <EditorContent editor={editor} />
      <FileLibraryDialog
        open={choosing}
        onOpenChange={setChoosing}
        workspaceId={workspaceId}
        max={1}
        leftBytes={leftBytes}
        onAdd={(files) => {
          const file = files[0];
          if (file) editor.chain().focus().insertContent({ type: "image", attrs: { fileId: file.id, alt: "" } }).run();
        }}
      />
    </div>
  );
}
