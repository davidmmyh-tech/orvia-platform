import { languagePrefix, type TemplateKey, templates } from "@orvistra/templates";
import type { Site } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";

/**
 * What every page of the demo says first (docs/features/sites/demo.md): that it is a sample store
 * in this template, that nothing is sold, and the way to the same store in each other template.
 * The platform's, outside what a template draws.
 */
export function DemoBanner({ site, template }: { site: Site; template: TemplateKey }) {
  const { t } = storefrontText(site.language);
  const name = (key: TemplateKey) => templates[key].name[site.language];
  const others = (Object.keys(templates) as TemplateKey[]).filter((key) => key !== template);
  return (
    <div data-testid="demo-banner" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-s-ink px-4 py-2 text-center text-sm text-s-bg">
      <p>{t("storefront.demo.text", { template: name(template) })}</p>
      {others.length > 0 && (
        <nav aria-label={t("storefront.demo.templates")}>
          <ul className="flex flex-wrap gap-x-3">
            {others.map((key) => (
              <li key={key}>
                <a href={`/${key}${languagePrefix(site.language, site.facts.defaultLanguage)}`} className="inline-flex min-h-9 items-center font-semibold underline underline-offset-4">
                  {t("storefront.demo.templates")}: {name(key)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
