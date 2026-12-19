import type { ReactNode } from "react";
import type { Link, PageKey } from "../../kit/pages.ts";
import type { ShownPicture } from "../../kit/view-types.ts";

/** Small pieces Essential's pages share. Markup only. */

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

/** A link that looks like a button. A real link, so it works with no script. */
export function ButtonLink({ href, children, tone = "main" }: { href: string; children: ReactNode; tone?: "main" | "outline" }) {
  const tones = {
    main: "bg-s-main text-s-on-main hover:opacity-90",
    outline: "border border-s-ink text-s-ink hover:bg-s-ink hover:text-s-bg",
  };
  return (
    <a
      href={href}
      className={`inline-flex min-h-11 items-center justify-center rounded-s px-6 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main ${tones[tone]}`}
    >
      {children}
    </a>
  );
}

/** Opens in a new tab only when it leaves the store. */
export const linkTarget = (to: PageKey | Link) => (typeof to !== "string" && to.kind === "url" && to.url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {});

/**
 * A picture with its place kept before it arrives (its real size when the store knows it), so
 * nothing moves when it loads. Decorative unless it is given words.
 */
export function Picture({ picture, alt = "", className = "", eager = false, sizes = "(min-width: 1024px) 50vw, 100vw" }: { picture: ShownPicture; alt?: string; className?: string; eager?: boolean; sizes?: string }) {
  return (
    <img
      src={picture.src}
      // The widths the picture exists in, and how wide it is drawn: the browser asks for the smallest that is enough.
      {...(picture.srcSet ? { srcSet: picture.srcSet, sizes } : {})}
      alt={alt}
      width={picture.width ?? undefined}
      height={picture.height ?? undefined}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`h-full w-full rounded-s object-cover ${className}`}
    />
  );
}

/** What stands where a picture would be when the store has none: the brand's colour and the name's first letter. */
export function PicturePlaceholder({ name, className = "" }: { name: string; className?: string }) {
  return (
    <div aria-hidden className={`flex h-full w-full items-center justify-center rounded-s bg-s-main ${className}`}>
      <span className="font-s-heading text-8xl font-semibold text-s-on-main opacity-25 sm:text-9xl">{[...name.trim()][0] ?? ""}</span>
    </div>
  );
}

/** A merchant's long text: its own line breaks become paragraphs. */
export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  return (
    <div className={`space-y-4 ${className}`}>
      {parts.map((part, index) => (
        <p key={index} className="whitespace-pre-line">
          {part}
        </p>
      ))}
    </div>
  );
}
