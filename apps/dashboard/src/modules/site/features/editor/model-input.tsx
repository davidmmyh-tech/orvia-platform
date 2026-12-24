import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { useT } from "@/lib/i18n";
import type { InputContext } from "./setting-input";
import { useModels } from "./use-models";

/**
 * A 3D model: one the team made for the workspace (the Designer makes them in chat), picked by its
 * name. The setting holds the file's id; the store's page shows the model where the template draws it.
 */
export function ModelInput({
  id,
  label,
  value,
  onChange,
  context,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  context: InputContext;
}) {
  const { t, locale } = useT();
  const models = useModels(context.workspaceId);
  const set = (fileId: string | null) => {
    onChange(fileId);
    context.commit();
  };

  if (models.isPending) return <Loader label={t("site.editor.model.loading")} showLabel={false} />;
  if (models.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("site.editor.model.failed")}
          <Button variant="outline" size="sm" onClick={() => models.refetch()}>
            {t("site.editor.model.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );

  const items = models.data.items;
  const named = (file: (typeof items)[number]) =>
    file.name ??
    t("site.editor.model.unnamed", {
      date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
        new Date(file.createdAt),
      ),
    });
  // A model chosen before that is gone from the files: said, and it can be taken off.
  const gone = value !== null && !items.some((file) => file.id === value);

  if (items.length === 0 && !value)
    return <p className="text-[13px] text-muted-foreground">{t("site.editor.model.none")}</p>;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Select value={gone ? "" : (value ?? "")} onValueChange={(next) => set(next || null)}>
          <SelectTrigger id={id} className="min-w-0 flex-1">
            <SelectValue placeholder={t("site.editor.model.choose")} />
          </SelectTrigger>
          <SelectContent>
            {items.map((file) => (
              <SelectItem key={file.id} value={file.id}>
                {named(file)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={value ? undefined : "invisible"}
          aria-label={t("site.editor.model.remove", { label })}
          onClick={() => set(null)}
        >
          {t("site.editor.remove")}
        </Button>
      </div>
      {gone && <p className="text-[13px] text-muted-foreground">{t("site.editor.model.gone")}</p>}
    </div>
  );
}
