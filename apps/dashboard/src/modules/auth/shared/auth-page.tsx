import { AuthLayout } from "@orvistra/ui/app/auth-layout";
import type { ComponentProps } from "react";
import { useT } from "@/lib/i18n";
import { websiteHref } from "@/lib/website";

/** AuthLayout for the dashboard: its name, and the logo leading to the website in the page's language. */
export function AuthPage(props: Omit<ComponentProps<typeof AuthLayout>, "brandName" | "home">) {
  const { t, locale } = useT();
  return (
    <AuthLayout
      {...props}
      brandName={t("app.name")}
      home={{ href: websiteHref(locale), label: t("auth.website") }}
    />
  );
}
