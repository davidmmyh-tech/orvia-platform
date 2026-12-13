import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** "Question? Link" under an auth form. */
export function AuthFooterLink({
  question,
  to,
  children,
}: {
  question?: string;
  to: "/sign-in" | "/sign-up" | "/forgot-password" | "/recover-account";
  children: ReactNode;
}) {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {question}{" "}
      <Link to={to} className="font-semibold text-brand-text underline-offset-4 hover:underline">
        {children}
      </Link>
    </p>
  );
}
