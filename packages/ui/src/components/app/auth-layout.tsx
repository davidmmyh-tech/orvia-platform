import { LogoMark } from "@orvia/brand";
import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { LanguageSwitch } from "./language-switch";

/** A centered card with the logo, for sign-in and other pages before the app shell. */
export function AuthLayout({
  brandName,
  title,
  description,
  children,
  wide = false,
}: {
  /** The app's name, for the logo's accessible title. */
  brandName: string;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-10">
      <div className="absolute end-4 top-4">
        <LanguageSwitch />
      </div>
      <Card className={wide ? "w-full max-w-md" : "w-full max-w-sm"}>
        <CardHeader className="items-center gap-3 text-center">
          <LogoMark className="size-10 text-brand" title={brandName} />
          <CardTitle>
            <h1 className="font-display text-xl font-semibold">{title}</h1>
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  );
}
