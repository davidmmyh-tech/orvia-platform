import Link from "next/link";
import { LogoTile } from "@orvistra/brand";
import { localizeHref, type Locale } from "@orvistra/content";
import type { LandingCopy } from "@/copy";

/** The logo and the name with the country under it (Orvistra is for Egypt only), leading home: the header's and the footer's. */
export function SiteBrand({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  return (
    <Link
      href={localizeHref("/", locale)}
      className="flex w-fit shrink-0 items-center gap-2.5 text-foreground no-underline"
    >
      <LogoTile size={34} decorative />
      <span className="flex flex-col gap-1">
        <span className="font-display text-xl leading-none font-bold tracking-tight">{copy.siteName}</span>{" "}
        <span className="text-[13px] leading-none font-medium text-muted-foreground">{copy.country}</span>
      </span>
    </Link>
  );
}
