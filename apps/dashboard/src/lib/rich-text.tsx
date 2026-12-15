import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * How the team's writing reads wherever it is shown (a chat reply, a role's answer, a draft in
 * review): headings, lists, links, code and tables. Put it on the element around RichText.
 */
export const RICH_TEXT_CLASS = [
  "space-y-3 text-start leading-relaxed",
  "[&_li]:ms-5 [&_ol]:list-decimal [&_ul]:list-disc",
  "[&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold",
  "[&_a]:text-brand-text [&_a]:underline",
  "[&_code]:rounded-md [&_code]:bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13px]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-subtle [&_pre]:p-3 [&_pre]:[direction:ltr] [&_pre_code]:p-0",
  "[&_hr]:border-border",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-[14px]",
  "[&_th]:bg-subtle [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:font-semibold [&_th]:whitespace-nowrap",
  "[&_td]:border-t [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
].join(" ");

/**
 * The team's writing, formatted: Markdown as models write it, tables included. A table wider
 * than its place scrolls on its own, so the page never does.
 */
export function RichText({ children }: { children: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={{
        table: ({ children: rows }) => (
          <div tabIndex={0} className="overflow-x-auto rounded-table border focus-visible:outline-2 focus-visible:outline-primary">
            <table>{rows}</table>
          </div>
        ),
      }}
    >
      {children}
    </Markdown>
  );
}
