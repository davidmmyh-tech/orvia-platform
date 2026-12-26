import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { type ChosenPlan, chosenPlanSearch } from "@/lib/chosen-plan";

/** "Question? Link" under an auth form. */
export function AuthFooterLink({
  question,
  to,
  chosen,
  children,
}: {
  question?: string;
  to: "/sign-in" | "/sign-up" | "/forgot-password" | "/recover-account";
  /** A plan chosen on the landing: it goes along between signing up and in. */
  chosen?: ChosenPlan;
  children: ReactNode;
}) {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {question}{" "}
      <Link to={to} search={chosenPlanSearch(chosen)} className="font-semibold text-brand-text underline-offset-4 hover:underline">
        {children}
      </Link>
    </p>
  );
}
