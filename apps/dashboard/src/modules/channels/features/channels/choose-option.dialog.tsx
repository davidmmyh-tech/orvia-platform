import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import type { Channel, SocialOption } from "../../shared/channels.service";

/**
 * One sign-in reached several places (social-publishing.md, Connecting): the person picks the
 * Facebook Page, or the LinkedIn profile or company page, their posts go to. UI only.
 */
export function ChooseOptionDialog({ channel, options, choosing, error, onChoose, onClose }: { channel: Channel; options: SocialOption[]; choosing: string | null; error: string | null; onChoose: (optionId: string) => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <Dialog open onOpenChange={(open) => !open && choosing === null && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("channels.choose.title", { channel: t(`brief.channel.${channel}`) })}</DialogTitle>
          <DialogDescription>{t("channels.choose.body")}</DialogDescription>
        </DialogHeader>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{t(`error.${error}` as never)}</AlertDescription>
          </Alert>
        )}
        <ul className="space-y-2">
          {options.map((option) => (
            <li key={option.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  <bdi>{option.name}</bdi>
                </p>
                <p className="text-[13px] text-muted-foreground">{t(`channels.choose.kind.${option.kind}`)}</p>
              </div>
              <Button variant="outline" size="sm" loading={choosing === option.id} disabled={choosing !== null && choosing !== option.id} aria-label={t("channels.choose.pick.named", { name: option.name })} onClick={() => onChoose(option.id)}>
                {t("channels.choose.pick")}
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
