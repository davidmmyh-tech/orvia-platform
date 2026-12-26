import { formatNumber } from "@orvistra/content";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gift as GiftIcon } from "lucide-react";
import { queryClient } from "./api";
import { type Gift, giftNoticesQuery, markGiftNoticesSeen } from "./gift-notices";
import { useT } from "./i18n";
import { MB } from "./limits";

/**
 * A gift from Orvistra, told once to the account's owner and admins when they open the account
 * (gifts.md): what was given and our team's note, if any. Closing it any way marks it seen for
 * this person, on every device. Text from the billing module's messages (`billing.gift.*`).
 */
export function GiftNotice({ accountId }: { accountId: string }) {
  const { t, locale } = useT();
  const notices = useQuery(giftNoticesQuery(accountId));
  const seen = useMutation({ mutationFn: () => markGiftNoticesSeen(accountId) });
  const gifts = notices.data ?? [];
  if (gifts.length === 0) return null;

  const close = () => {
    // Closed at once; a mark that does not reach the API shows the notice again next time.
    queryClient.setQueryData(giftNoticesQuery(accountId).queryKey, []);
    seen.mutate();
  };
  const line = (gift: Gift) => t(`billing.gift.${gift.feature}`, { count: gift.feature === "storageMb" ? formatFileSize(gift.quantity * MB, locale) : formatNumber(gift.quantity, locale) });

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent closeLabel={t("ui.close")} className="sm:max-w-md">
        <GiftMark />
        <DialogHeader className="sm:text-center">
          <DialogTitle className="font-display text-2xl">{t(gifts.length > 1 ? "billing.gift.title.many" : "billing.gift.title")}</DialogTitle>
          <DialogDescription>{t("billing.gift.intro")}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {gifts.map((gift) => (
            <li key={gift.id} className="space-y-2 rounded-lg border border-border px-4 py-3">
              <p className="font-medium">{line(gift)}</p>
              {gift.feature === "aiCredits" && <p className="text-[13px] text-muted-foreground">{t("billing.gift.aiCredits.note")}</p>}
              {gift.message && (
                <blockquote className="border-s-2 border-brand ps-3 text-muted-foreground" dir="auto">
                  <span className="block text-[13px]">{t("billing.gift.note")}</span>
                  {gift.message}
                </blockquote>
              )}
            </li>
          ))}
        </ul>
        <p className="text-center text-muted-foreground">{t("billing.gift.keep")}</p>
        <DialogFooter className="sm:justify-center">
          <Button asChild variant="outline" onClick={close}>
            <Link to="/accounts/$accountId/billing" params={{ accountId }} search={{}}>
              {t("billing.gift.seePlan")}
            </Link>
          </Button>
          <Button onClick={close}>{t("billing.gift.thanks")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The mark above the notice, drawn from the logo's own parts: the deep blue tile, a white ring
 * that draws in once around the gift, and the yellow dot that lands when the ring closes. It
 * plays once and rests; still for people who ask for less motion.
 */
function GiftMark() {
  return (
    <div aria-hidden className="relative mx-auto grid size-20 place-items-center rounded-2xl bg-brand-deep text-white animate-in fade-in zoom-in-90 duration-500">
      <svg viewBox="0 0 80 80" className="absolute inset-0 size-full -rotate-90" fill="none">
        <circle cx="40" cy="40" r="27" pathLength={1} stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="animate-ring-in" />
      </svg>
      <GiftIcon className="size-7" strokeWidth={1.75} />
      <span className="absolute end-2.5 top-2.5 size-3.5 rounded-full bg-brand-yellow animate-dot-pop" />
    </div>
  );
}
