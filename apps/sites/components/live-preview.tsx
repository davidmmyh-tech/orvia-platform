"use client";

import { isCatalogPage, isTemplateKey, languagePrefix, PREVIEW_SOURCE, readEditorMessage, readSettings, type ReadyMessage, type ShownPage, type TemplateDefinition, templates } from "@orvistra/templates";
import { useEffect, useState } from "react";
import { pageAddress, type PageExtra, type Site } from "@/lib/site";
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
export function LivePreview({ site, slug, page, base, editorOrigins, catalog, path, pictures, custom }: { site: Site; slug: string; page: ShownPage; base: string; editorOrigins: readonly string[] } & PageExtra) {
  const [live, setLive] = useState<Pick<Site, "template" | "settings" | "pictures">>({ template: site.template, settings: site.settings, pictures: site.pictures });

  useEffect(() => {
    if (editorOrigins.length === 0) return;
    const onMessage = (event: MessageEvent) => {
      if (!editorOrigins.includes(event.origin)) return;
      const message = readEditorMessage(event.data);
      if (!message) return;
      if (message.type === "show") {
        // Another page, or the same one in another language, is another address: the frame goes there, and says it is ready again.
        const language = message.language && site.facts.languages.includes(message.language) ? message.language : site.language;
        // One of the catalog's pages, or a custom one, has no key the editor knows: it stays where it is, in the language asked for.
        const here = page === "notFound" || page === "custom" || isCatalogPage(page) ? null : page;
        const to = message.page ?? here;
        if (to !== null && (to !== page || language !== site.language)) window.location.assign(pageAddress(base, to, site, language));
        else if (to === null && language !== site.language) window.location.assign(path ? `${base}${languagePrefix(language, site.facts.defaultLanguage)}${path}` : pageAddress(base, "home", site, language));
        return;
      }
      // Another template than the store's is drawn too: that is how a person choosing one sees their own store in it (sites/templates.md).
      const { template } = message;
      if (!isTemplateKey(template)) return;
      const settings = readSettings(templates[template] as unknown as TemplateDefinition<unknown>, message.settings, message.version);
      if (settings !== null) setLive({ template, settings, pictures: message.pictures });
    };
    window.addEventListener("message", onMessage);
    // In an editor's frame: tell it this page can draw now, so it sends what is being edited.
    if (window.parent !== window) {
      const ready: ReadyMessage = { source: PREVIEW_SOURCE, type: "ready", page, language: site.language };
      for (const origin of editorOrigins) window.parent.postMessage(ready, origin);
    }
    return () => window.removeEventListener("message", onMessage);
  }, [editorOrigins, site, page, base, path]);

  const shown: Site = { ...site, ...live };
  const { t } = storefrontText(site.language);
  return (
    <StoreRoot
      site={shown}
      slug={slug}
      banner={
        <p data-testid="preview-banner" className="bg-s-ink px-4 py-1.5 text-center text-xs text-s-bg">
          {t("storefront.preview.banner")}
        </p>
      }
    >
      <StorePage site={shown} page={page} base={base} catalog={catalog} path={path} pictures={pictures} custom={custom} />
      {/* Nothing is sent from a preview: the footer's words are there without the link. */}
      <StoreFooter language={site.language} reportHref={null} accountHref={null} />
    </StoreRoot>
  );
}
