import type { ChatHours } from "@orvistra/templates";
import type { ReactNode } from "react";
import { settings } from "@/lib/settings";
import type { Site } from "@/lib/site";
import { MESSAGES_API } from "@/lib/store-routes";
import { storefrontText } from "@/lib/storefront-text";
import { ChatBubble } from "./chat-bubble";
import { contactFormView } from "./contact-form-for";

/**
 * The chat bubble a public store's layout mounts (docs/features/sites/messages.md), with the
 * platform's words in the page's language, the store's hours, and the message form it shows while
 * the store is away.
 */
export function chatBubbleFor(site: Site, bubble: { hours: ChatHours; timeZone: string }): ReactNode {
  const { t } = storefrontText(site.language);
  return (
    <ChatBubble
      view={{
        language: site.language,
        country: site.facts.country,
        hours: bubble.hours,
        timeZone: bubble.timeZone,
        realtimeUrl: settings().realtimeUrl,
        away: contactFormView(site, MESSAGES_API, "chat_away"),
        words: {
          open: t("storefront.chat.open"),
          close: t("storefront.chat.close"),
          title: t("storefront.chat.title"),
          newReply: t("storefront.chat.newReply"),
          intro: t("storefront.chat.intro"),
          loading: t("storefront.chat.loading"),
          loadFailed: t("storefront.chat.loadFailed"),
          retry: t("storefront.chat.retry"),
          you: t("storefront.chat.you"),
          store: t("storefront.chat.store"),
          lineLabel: t("storefront.chat.line.label"),
          send: t("storefront.chat.send"),
          pictureAdd: t("storefront.chat.picture.add"),
          pictureRemove: t("storefront.chat.picture.remove"),
          pictureChosen: t("storefront.chat.picture.chosen"),
          pictureAlt: t("storefront.chat.picture.alt"),
          pictureDrop: t("storefront.chat.picture.drop"),
          problems: {
            failed: t("storefront.chat.failed"),
            tooMany: t("storefront.chat.tooMany"),
            pictureTooLarge: t("storefront.chat.pictureTooLarge"),
            pictureUnsupported: t("storefront.chat.pictureUnsupported"),
            gone: t("storefront.chat.gone"),
            off: t("storefront.chat.off"),
          },
          awayTitle: t("storefront.chat.away.title"),
          awayBack: t("storefront.chat.away.back"),
          awayLater: t("storefront.chat.away.later"),
          askTitle: t("storefront.chat.ask.title"),
          askText: t("storefront.chat.ask.text"),
          askSave: t("storefront.chat.ask.save"),
          askDone: t("storefront.chat.ask.done"),
          askFailed: t("storefront.chat.ask.failed"),
          nameLabel: t("storefront.message.name.label"),
          emailLabel: t("storefront.message.email.label"),
          phoneLabel: t("storefront.message.phone.label"),
          reachRequired: t("storefront.message.reach.required"),
          emailInvalid: t("storefront.message.email.invalid"),
          phoneInvalid: t("storefront.message.phone.invalid"),
        },
      }}
    />
  );
}
