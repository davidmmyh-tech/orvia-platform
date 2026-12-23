import { ContactForm, type ContactFormView, type ContactSource } from "@orvistra/templates/view";
import type { ReactNode } from "react";
import type { Site } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";

/**
 * The message form a store's contact page hands its template (docs/features/sites/messages.md),
 * with the platform's words in the page's language. `action`: where it sends, on the store's own
 * host; null in a preview or a sample store, where it is drawn and sends nothing.
 */
export function contactFormFor(site: Site, action: string | null): ReactNode {
  return <ContactForm form={contactFormView(site, action)} />;
}

/** The form's view: also the chat bubble's while the store is away (`chat_away`). */
export function contactFormView(
  site: Site,
  action: string | null,
  source?: ContactSource,
): ContactFormView {
  const { t } = storefrontText(site.language);
  return {
    action,
    language: site.language,
    country: site.facts.country,
    source,
    words: {
      title: t("storefront.message.title"),
      intro: t("storefront.message.intro"),
      kindLabel: t("storefront.message.kind.label"),
      kinds: {
        question: t("storefront.message.kind.question"),
        feedback: t("storefront.message.kind.feedback"),
        complaint: t("storefront.message.kind.complaint"),
      },
      kindRequired: t("storefront.message.kind.required"),
      bodyLabel: t("storefront.message.body.label"),
      bodyRequired: t("storefront.message.body.required"),
      nameLabel: t("storefront.message.name.label"),
      emailLabel: t("storefront.message.email.label"),
      phoneLabel: t("storefront.message.phone.label"),
      reachHint: t("storefront.message.reach.hint"),
      reachRequired: t("storefront.message.reach.required"),
      emailInvalid: t("storefront.message.email.invalid"),
      phoneInvalid: t("storefront.message.phone.invalid"),
      send: t("storefront.message.send"),
      doneTitle: t("storefront.message.done.title"),
      doneText: t("storefront.message.done.text"),
      another: t("storefront.message.another"),
      failed: t("storefront.message.failed"),
      tooMany: t("storefront.message.tooMany"),
      closed: t("storefront.message.closed"),
      sample: t("storefront.message.sample"),
    },
  };
}
