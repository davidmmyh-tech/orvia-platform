import type { ReactNode } from "react";
import { channelsBeside, hasContact } from "./business.ts";
import type { StoreFacts } from "./facts.ts";
import type { Link, PageKey } from "./pages.ts";
import type { ShownPicture, StoreTextKey } from "./view-types.ts";

/**
 * Small pieces every template's pages are made of, in the store's own colours, fonts and corners.
 * Markup only. How a page is laid out is the template's; what works the same everywhere is here.
 */

/** A link that looks like a button. A real link, so it works with no script. */
export function ButtonLink({ href, children, tone = "main" }: { href: string; children: ReactNode; tone?: "main" | "outline" }) {
  const tones = {
    main: "bg-s-main text-s-on-main hover:opacity-90",
    outline: "border border-s-ink text-s-ink hover:bg-s-ink hover:text-s-bg",
  };
  return (
    <a
      href={href}
      className={`inline-flex min-h-11 items-center justify-center rounded-store px-6 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main ${tones[tone]}`}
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
      className={`h-full w-full rounded-store object-cover ${className}`}
    />
  );
}

/** What stands where a picture would be when the store has none: the brand's colour and the name's first letter. */
export function PicturePlaceholder({ name, className = "" }: { name: string; className?: string }) {
  return (
    <div aria-hidden className={`flex h-full w-full items-center justify-center rounded-store bg-s-main ${className}`}>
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

/**
 * The ways to reach the business the brief lists, beside its own contact details (`channelsBeside`: WhatsApp is said once).
 * A handle that is a safe address is a link; anything else is shown as written. With none it says so, unless the business gave contact details.
 */
export function Channels({ facts, text }: { facts: Pick<StoreFacts, "channels" | "contact">; text: (key: StoreTextKey) => string }) {
  const channels = channelsBeside(facts);
  if (channels.length === 0 && hasContact(facts.contact)) return null;
  if (channels.length === 0) return <p className="rounded-store border border-s-line bg-s-soft p-5 text-s-muted">{text("contact.empty")}</p>;
  return (
    <dl className="divide-y divide-s-line rounded-store border border-s-line">
      {channels.map((item, index) => (
        <div key={index} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4">
          <dt className="font-semibold capitalize">{item.channel.replaceAll("_", " ")}</dt>
          <dd className="text-s-muted">
            {/^https:\/\/\S+$/i.test(item.handle) ? (
              <a href={item.handle} target="_blank" rel="noopener noreferrer" className="text-s-link underline underline-offset-4">
                <bdi dir="ltr">{item.handle.replace(/^https:\/\/(www\.)?/i, "")}</bdi>
              </a>
            ) : (
              <bdi dir="ltr">{item.handle}</bdi>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
