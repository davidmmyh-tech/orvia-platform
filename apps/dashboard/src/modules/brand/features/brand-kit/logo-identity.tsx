import { errorKeyOf } from "@orvistra/api-client/form";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import type { useLogoIdentity } from "./use-brand";

/**
 * What one reading of the logo gave the brand: its colours, and its fonts. Fonts the brand had
 * are never replaced: the ones that suit the logo wait here for the person to use. UI only; see
 * useLogoIdentity.
 */
export function LogoIdentityResult({ identity }: { identity: ReturnType<typeof useLogoIdentity> }) {
  const { t } = useT();
  const { result } = identity;
  if (!result) return null;
  return (
    <div className="space-y-3 rounded-lg bg-subtle p-4 text-sm" role="status">
      <p className="font-semibold">{t(`brand.identity.colors.${result.colors}`)}</p>
      <p className={result.fonts === "saved" ? "font-semibold" : "text-muted-foreground"}>{t(`brand.identity.fonts.${result.fonts}`)}</p>
      {result.suggestion && (
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {(["heading", "body"] as const).map((part) => (
            <div key={part} className="flex gap-2">
              <dt className="text-muted-foreground">{t(`brand.identity.${part}`)}</dt>
              <dd className="font-semibold" dir="ltr">
                {result.suggestion![part] ?? t("brand.identity.none")}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {result.fonts === "suggested" &&
        (identity.applied ? (
          <p className="text-[13px] font-semibold">{t("brand.identity.applied")}</p>
        ) : (
          <Button type="button" size="sm" loading={identity.applying} onClick={identity.apply}>
            {t("brand.identity.use")}
          </Button>
        ))}
      {identity.applyError != null && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {t(errorKeyOf(identity.applyError))}
        </p>
      )}
      {result.credits > 0 && <p className="text-[13px] text-muted-foreground">{t("brand.identity.credits", { credits: result.credits })}</p>}
    </div>
  );
}
