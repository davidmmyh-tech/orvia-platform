import { errorText } from "@/lib/error-text";
import { Switch } from "@orvistra/ui/ui/switch";
import { type Flag, FLAG_LABELS } from "../../shared/flags-query";
import { useSetFlag } from "./use-set-flag";

/** The on/off switch of one flag, with its status. UI only; the change shows at once (see useSetFlag). */
export function SetFlagSwitch({ flag }: { flag: Flag }) {
  const { set, error } = useSetFlag(flag);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Switch
        checked={flag.enabled}
        onCheckedChange={set}
        aria-label={`${FLAG_LABELS[flag.key].name} on`}
      />
      <span className="text-sm font-semibold">{(flag.enabled ? "On" : "Off")}</span>
      {error != null && (
        <span role="alert" className="text-sm font-semibold text-error">
          {errorText(error)}
        </span>
      )}
    </div>
  );
}
