/** The confirmation before a skill is removed (docs/features/skills.md). UI only. */
import { errorKeyOf } from "@orvistra/api-client/form";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import type { useSkills } from "./use-skills";

/** Removing a skill from its row, after a confirmation. One the API does not remove says why here. UI only; see useSkills. */
export function RemoveSkillDialog({ remove }: { remove: ReturnType<typeof useSkills>["remove"] }) {
  const { t } = useT();
  return (
    <Dialog open={remove.asked !== null} onOpenChange={(next) => !next && remove.cancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("team.skills.remove.title", { name: remove.asked?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t("team.skills.remove.description")}</DialogDescription>
        </DialogHeader>
        {remove.error ? (
          <p role="alert" className="text-[13px] font-semibold text-error">
            {t(errorKeyOf(remove.error))}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" disabled={remove.pending} onClick={remove.cancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" loading={remove.pending} onClick={remove.confirm}>
            {t("team.skills.remove.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
