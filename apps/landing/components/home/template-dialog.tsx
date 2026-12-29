"use client";

import { useEffect, useState } from "react";
import { LogoTile } from "@orvistra/brand";
import type { Locale } from "@orvistra/content";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { ExternalLink, Monitor, RotateCw, Smartphone } from "lucide-react";
import type { LandingCopy } from "@/copy";
import type { TemplateCard } from "@/lib/templates";

type Text = LandingCopy["store"]["templates"];
type Screen = "computer" | "phone";

const SCREENS: { key: Screen; icon: typeof Monitor }[] = [
  { key: "computer", icon: Monitor },
  { key: "phone", icon: Smartphone },
];

/** After this long with nothing loaded, the visitor is told and offered other ways, in ms. */
const SLOW_MS = 12_000;

type Props = {
  cards: TemplateCard[];
  card: TemplateCard;
  open: boolean;
  text: Text;
  locale: Locale;
  onOpenChange: (open: boolean) => void;
  onChoose: (key: string) => void;
};

/**
 * A template's sample store, live in a dialog over the page (docs/features/sites/demo.md): every
 * page of it can be opened, on a computer's screen or a phone's, and the other templates are one
 * press away.
 */
export function TemplateDialog({ cards, card, open, text, locale, onOpenChange, onChoose }: Props) {
  const [screen, setScreen] = useState<Screen>("computer");
  if (!card.demo) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={text.close}
        className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-none md:h-[92dvh] md:w-[min(88rem,calc(100%-3rem))] md:rounded-3xl"
      >
        <DialogTitle className="sr-only">{text.open.replace("{name}", card.name)}</DialogTitle>
        <DialogDescription className="sr-only">{text.note}</DialogDescription>
        <Tabs dir={locale === "ar" ? "rtl" : "ltr"} value={card.key} onValueChange={onChoose} className="min-h-0 flex-1 gap-0">
          <div className="flex items-center gap-x-6 border-b border-border py-2 ps-5 pe-16">
            <TabsList aria-label={text.title} className="min-w-0 flex-1 shadow-none">
              {cards.map((each) => (
                <TabsTrigger key={each.key} value={each.key}>
                  {each.name}
                </TabsTrigger>
              ))}
            </TabsList>
            <div role="group" aria-label={text.screens.label} className="flex shrink-0 gap-1 rounded-xl bg-subtle p-1 max-md:hidden">
              {SCREENS.map(({ key, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={screen === key}
                  onClick={() => setScreen(key)}
                  className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-4 focus-visible:ring-focus aria-pressed:bg-card aria-pressed:text-foreground"
                >
                  <Icon aria-hidden className="size-4" />
                  {text.screens[key]}
                </button>
              ))}
            </div>
            <Button asChild variant="ghost" className="shrink-0 max-md:size-11 max-md:px-0">
              <a href={card.demo} target="_blank" rel="noopener">
                <span className="max-md:sr-only">{text.newTab}</span>
                <ExternalLink aria-hidden />
              </a>
            </Button>
          </div>
          <TabsContent value={card.key} className="flex min-h-0 flex-1 justify-center bg-subtle">
            <SampleStore key={card.key} address={card.demo} name={card.name} screen={screen} text={text} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The store itself in a frame. A frame on another address never says that it failed, only that it
 * loaded, so one that takes too long is said to be slow, with a way to try again. The screen
 * changes only its size: the page the visitor reached stays open.
 */
function SampleStore({ address, name, screen, text }: { address: string; name: string; screen: Screen; text: Text }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "slow" | "loaded">("loading");

  useEffect(() => {
    const timer = setTimeout(() => setState((now) => (now === "loading" ? "slow" : now)), SLOW_MS);
    return () => clearTimeout(timer);
  }, [attempt]);

  function again() {
    setState("loading");
    setAttempt(attempt + 1);
  }

  return (
    <div
      className={`relative overflow-hidden bg-card transition-[width,height,border-radius,border-width] duration-300 motion-reduce:transition-none ${
        screen === "phone" ? "md:my-auto md:h-[min(844px,calc(100%-2.5rem))] md:w-[406px] md:rounded-[44px] md:border-8 md:border-[#0F1222]" : ""
      } h-full w-full`}
    >
      <iframe
        key={attempt}
        src={address}
        title={text.thumbnail.replace("{name}", name)}
        onLoad={() => setState("loaded")}
        // Its own scripts and forms and nothing more: it cannot move this window.
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        className={`h-full w-full border-0 bg-white transition-opacity duration-300 ${state === "loaded" ? "" : "opacity-0"}`}
      />
      {state !== "loaded" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
          {/* The product's own loader (@orvistra/ui/app/loader), which reads a catalog the landing does not have. */}
          <div role="status" className="flex flex-col items-center gap-3">
            <LogoTile size={44} decorative ringClassName="animate-ring-draw motion-reduce:animate-none" dotClassName="animate-dot-pulse motion-reduce:animate-none" />
            <span className="text-sm text-muted-foreground">{state === "slow" ? text.slow : text.loading}</span>
          </div>
          <Button variant="outline" onClick={again} className={state === "slow" ? "" : "invisible"}>
            <RotateCw aria-hidden />
            {text.retry}
          </Button>
        </div>
      )}
    </div>
  );
}
