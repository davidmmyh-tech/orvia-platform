import { Button } from "@orvistra/ui/ui/button";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { useT } from "@/lib/i18n";
import { replyLinks } from "./message-rules";

/** How to answer a shopper outside Orvistra: email, a call, WhatsApp, as far as they left a way. Messages and chats both show it. */
export function ReachLinks({ email, phone }: { email: string | null; phone: string | null }) {
  const { t } = useT();
  const links = replyLinks({ email, phone });
  return (
    <>
      {links.email && (
        <Button asChild variant="outline" size="sm">
          <a href={links.email}>
            <Mail aria-hidden /> {t("inbox.reply.email")}
          </a>
        </Button>
      )}
      {links.call && (
        <Button asChild variant="outline" size="sm">
          <a href={links.call}>
            <Phone aria-hidden /> {t("inbox.reply.call")}
          </a>
        </Button>
      )}
      {links.whatsapp && (
        <Button asChild variant="outline" size="sm">
          <a href={links.whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden /> {t("inbox.reply.whatsapp")}
          </a>
        </Button>
      )}
    </>
  );
}
