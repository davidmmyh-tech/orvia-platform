import { agents, LogoMark } from "@orvia/brand";
import { AgentAvatar } from "@orvia/ui/app/agent-avatar";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { useT } from "@/lib/i18n";
import { websiteHref } from "@/lib/website";

/** Delays for the team tiles coming in one after another; none under reduced motion. */
const STAGGER = ["delay-100", "delay-150", "delay-200", "delay-300", "delay-500", "delay-700"] as const;

/**
 * The brand side of sign-in and sign-up: what Orvia is, the six agents, and a draft waiting for
 * you. The brand blue in both themes. Everything below the text is decorative and inert.
 * It always fits the window: on short windows the draft, then the body text, are left out.
 */
export function AuthBrandPanel() {
  const { t, locale } = useT();

  return (
    <section className="relative flex h-full flex-col justify-between gap-8 overflow-hidden rounded-3xl bg-brand-deep p-10 text-white xl:px-14">
      {/* Two rings echoing the mark, behind everything. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -end-40 -top-40 size-[30rem] rounded-full border-[56px] border-white/5"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -start-24 size-64 rounded-full border-[32px] border-white/5"
      />

      {/* The website, like the logo beside the form. */}
      <a
        href={websiteHref(locale)}
        aria-label={t("auth.website")}
        className="relative flex items-center gap-2.5 self-start rounded-lg font-display text-xl font-bold text-white no-underline focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none"
      >
        {/* White ring (the text color) and yellow dot: the mark as the tile shows it, on the same deep blue. */}
        <LogoMark width={34} height={34} strokeWidth={2.8} dotRadius={1.8} aria-hidden="true" />
        <span aria-hidden="true">{t("app.name")}</span>
      </a>

      <div className="relative max-w-lg space-y-5">
        <p className="font-display text-4xl leading-[1.1] font-bold text-balance xl:text-5xl">
          {t("auth.brand.headline")}
        </p>
        <p className="text-lg leading-relaxed text-white/80 [@media(max-height:640px)]:hidden">{t("auth.brand.body")}</p>
      </div>

      <div aria-hidden="true" inert className="relative space-y-4">
        <p className="text-sm font-medium text-white/80">{t("auth.brand.team")}</p>
        <ul className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
          {agents.map((agent, index) => (
            <li
              key={agent.id}
              className={`flex items-center gap-3 rounded-xl bg-white/10 p-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-both motion-safe:duration-500 ${STAGGER[index]}`}
            >
              <AgentAvatar id={agent.id} size={32} />
              <span className="truncate text-sm font-semibold">{t(`auth.brand.agent.${agent.id}`)}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-3 rounded-2xl bg-background p-5 text-foreground [@media(max-height:860px)]:hidden motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:fill-mode-both motion-safe:delay-700 motion-safe:duration-700">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5 text-[13px] font-medium text-muted-foreground">
              <AgentAvatar id="copywriter" size={28} />
              {t("auth.brand.approval.from")}
            </span>
            <Badge variant="warn">{t("auth.brand.approval.status")}</Badge>
          </div>
          <p className="font-display text-xl leading-snug font-semibold">{t("auth.brand.approval.draft")}</p>
          <div className="flex gap-2">
            <Button tabIndex={-1} className="flex-1">
              {t("auth.brand.approval.approve")}
            </Button>
            <Button tabIndex={-1} variant="outline" className="flex-1">
              {t("auth.brand.approval.requestChanges")}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
