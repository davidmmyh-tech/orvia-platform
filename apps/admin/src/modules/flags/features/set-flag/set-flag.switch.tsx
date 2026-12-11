import { Switch } from "@orvia/ui/ui/switch";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
import { type Flag, FLAG_LABELS } from "../../shared/flags-query";
import { useSetFlag } from "./use-set-flag";

/** The on/off switch of one flag, with its status. UI only; the change shows at once (see useSetFlag). */
export function SetFlagSwitch({ flag }: { flag: Flag }) {
  const { t } = useT();
  const { set, error } = useSetFlag(flag);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Switch
        checked={flag.enabled}
        onCheckedChange={set}
        aria-label={t("flags.switch.label", { name: t(FLAG_LABELS[flag.key].name) })}
      />
      <span className="text-sm font-semibold">{t(flag.enabled ? "flags.status.on" : "flags.status.off")}</span>
      {error != null && (
        <span role="alert" className="text-sm font-semibold text-error">
          {t(errorKeyOf(error))}
        </span>
      )}
    </div>
  );
}
