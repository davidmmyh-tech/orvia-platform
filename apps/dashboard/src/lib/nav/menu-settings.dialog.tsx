import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Switch } from "@orvistra/ui/ui/switch";
import { useT } from "../i18n";
import type { NavGroup, WorkspacePage } from "./workspace-pages";

/**
 * Choosing what the side menu shows in this workspace (decided 2026-12-24): a switch for each
 * group of pages the person has, on until they turn it off. It says what turning one off does and
 * does not do: the pages stay, and the search still opens them. UI only; see useHiddenGroups.
 */
export function MenuSettingsDialog({ open, onOpenChange, groups, isHidden, setHidden }: { open: boolean; onOpenChange: (open: boolean) => void; groups: ReadonlyArray<{ id: NavGroup; pages: readonly WorkspacePage[] }>; isHidden: (group: NavGroup) => boolean; setHidden: (group: NavGroup, hide: boolean) => void }) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("nav.customize.title")}</DialogTitle>
          <DialogDescription className="text-start">{t("nav.customize.intro")}</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-xl border">
          {groups.map((group) => {
            const name = t(`nav.group.${group.id}`);
            const id = `menu-show-${group.id}`;
            return (
              <li key={group.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                <label htmlFor={id} className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-medium">{name}</span>
                  <span className="block text-[13px] text-muted-foreground">{group.pages.map((page) => t(page.label)).join(", ")}</span>
                </label>
                <Switch id={id} checked={!isHidden(group.id)} onCheckedChange={(shown) => setHidden(group.id, !shown)} />
              </li>
            );
          })}
        </ul>
        <p className="text-[13px] text-muted-foreground">{t("nav.customize.kept")}</p>
      </DialogContent>
    </Dialog>
  );
}
