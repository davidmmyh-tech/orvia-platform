"use client";

import { isPreviewPlace, isTemplateKey, PREVIEW_SOURCE, readEditorMessage, readSettings, type ReadyMessage, type ShownPage, type TemplateDefinition, templates } from "@orvistra/templates";
import { useEffect, useState } from "react";
import { placeAddress, placeOf, type PreviewPlaces } from "@/lib/preview-places";
import type { PageExtra, Site } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { StoreFooter } from "./store-footer";
import { StorePage } from "./store-page";
import { StoreRoot } from "./store-root";

/**
 * A preview's page, drawn again in the browser (docs/features/sites/editor.md): it starts as the
 * server drew it, and when the dashboard's editor sends changed settings it draws them in place.
 * Nothing is reloaded and nothing covers the page, so it does not blink and keeps its place.
 * Only a message from one of `editorOrigins` is read, and its settings go through the template's
 * schema like any stored ones; anything that does not read is ignored and the page stays as it is.
 * The store's facts never come by message.
 */
export function LivePreview({ site, slug, page, base, editorOrigins, places, sample, catalog, path, pictures, custom, platform, cart, contact }: { site: Site; slug: string; page: ShownPage; base: string; editorOrigins: readonly string[]; places: PreviewPlaces; sample: boolean } & PageExtra) {
  const [live, setLive] = useState<Pick<Site, "template" | "settings" | "pictures" | "models" | "videos">>({ template: site.template, settings: site.settings, pictures: site.pictures, models: site.models, videos: site.videos });

  useEffect(() => {
    if (editorOrigins.length === 0) return;
    const onMessage = (event: MessageEvent) => {
      if (!editorOrigins.includes(event.origin)) return;
      const message = readEditorMessage(event.data);
      if (!message) return;
      if (message.type === "show") {
        // Another page, or the same one in another language, is another address: the frame goes there, and says it is ready again.
        const language = message.language && site.facts.languages.includes(message.language) ? message.language : site.language;
        const to = message.page && message.page !== placeOf(page) ? places[message.page] : undefined;
        // The same page in another language: where it is now (a product stays that product), else its place, else the home page.
        const here = path ?? places[placeOf(page) ?? "home"] ?? "/";
        if (to !== undefined) window.location.assign(placeAddress(base, to, language, site.facts.defaultLanguage));
        else if (language !== site.language) window.location.assign(placeAddress(base, here, language, site.facts.defaultLanguage));
        return;
      }
      // Another template than the store's is drawn too: that is how a person choosing one sees their own store in it (sites/templates.md).
      const { template } = message;
      if (!isTemplateKey(template)) return;
      const settings = readSettings(templates[template] as unknown as TemplateDefinition<unknown>, message.settings, message.version);
      if (settings !== null) setLive((was) => ({ template, settings, pictures: message.pictures, models: message.models ?? was.models, videos: message.videos ?? was.videos }));
    };
    window.addEventListener("message", onMessage);
    // In an editor's frame: tell it this page can draw now, so it sends what is being edited.
    if (window.parent !== window) {
      const ready: ReadyMessage = { source: PREVIEW_SOURCE, type: "ready", page, language: site.language, places: Object.keys(places).filter(isPreviewPlace) };
      for (const origin of editorOrigins) window.parent.postMessage(ready, origin);
    }
    return () => window.removeEventListener("message", onMessage);
  }, [editorOrigins, site, page, base, path, places]);

  const shown: Site = { ...site, ...live };
  const { t } = storefrontText(site.language);
  return (
    <StoreRoot
      site={shown}
      slug={slug}
      banner={
        <p data-testid="preview-banner" className="bg-s-ink px-4 py-1.5 text-center text-xs text-s-bg">
          {t("storefront.preview.banner")}
          {sample && <span className="block">{t("storefront.preview.sample")}</span>}
        </p>
      }
    >
      <StorePage site={shown} page={page} base={base} catalog={catalog} path={path} pictures={pictures} custom={custom} platform={platform} cart={cart} contact={contact} />
      {/* Nothing is sent from a preview: the footer's words are there without the link. */}
      <StoreFooter language={site.language} reportHref={null} accountHref={null} />
    </StoreRoot>
  );
}
