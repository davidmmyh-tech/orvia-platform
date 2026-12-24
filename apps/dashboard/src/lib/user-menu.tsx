import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@orvistra/ui/ui/dropdown-menu";
import type { Locale } from "@orvistra/i18n";
import { setTheme, useTheme } from "@orvistra/ui/app/theme-switch";
import { Link } from "@tanstack/react-router";
import {
  Building2,
  ChevronsUpDown,
  CreditCard,
  Globe,
  LayoutGrid,
  LogOut,
  Moon,
  SlidersHorizontal,
  Sun,
  UserRound,
  Users,
} from "lucide-react";
import { useT } from "./i18n";
import type { Me } from "./session";
import { useLanguage } from "./use-language";

/** The person's first letter: their avatar until people have pictures. */
function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-subtle font-display text-sm font-bold text-foreground"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

type Props = {
  me: Me;
  /** The account being worked in, when the user is its owner or an admin: its members and workspaces. */
  managedAccountId: string | null;
  /** The account the user owns: its settings. */
  ownedAccountId: string | null;
  onSignOut: () => void;
  /** Opens the choice of what the side menu shows; left out where there is no side menu to choose for. */
  onCustomizeMenu?: () => void;
  /** compact: the avatar alone (the folded bar on small screens). */
  compact?: boolean;
};

/**
 * The signed-in person's menu, at the foot of the side bar: who they are, their profile and
 * language (saved on the profile), light or dark and what the side menu shows (kept in this browser); managing the account (members, workspaces and billing for its
 * owner and admins, settings for its owner); and sign out.
 */
export function UserMenu({
  me,
  managedAccountId,
  ownedAccountId,
  onSignOut,
  onCustomizeMenu,
  compact = false,
}: Props) {
  const { t } = useT();
  const { setLanguage } = useLanguage();
  const dark = useTheme() === "dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("nav.userMenu")}
        className={
          compact
            ? "rounded-full outline-none focus-visible:outline-2 focus-visible:outline-primary"
            : "flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-2 text-start outline-none hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary data-[state=open]:bg-subtle"
        }
      >
        <Avatar name={me.user.name} />
        {!compact && (
          <>
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm font-semibold">{me.user.name}</span>
              <span className="truncate text-xs text-muted-foreground" dir="ltr">
                {me.user.email}
              </span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? "bottom" : "top"}
        align={compact ? "end" : "start"}
        className="w-64"
      >
        <DropdownMenuLabel className="truncate text-xs font-medium text-muted-foreground" dir="ltr">
          {me.user.email}
        </DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/settings/profile">
              <UserRound aria-hidden />
              {t("nav.profile")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Globe aria-hidden />
              {t("nav.language")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={me.user.locale}
                onValueChange={(value) => setLanguage(value as Locale)}
              >
                <DropdownMenuRadioItem value="en" lang="en">
                  English
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="ar" lang="ar">
                  العربية
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onSelect={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
            {t(dark ? "common.theme.light" : "common.theme.dark")}
          </DropdownMenuItem>
          {onCustomizeMenu && (
            <DropdownMenuItem onSelect={onCustomizeMenu}>
              <SlidersHorizontal aria-hidden />
              {t("nav.customize")}
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        {(managedAccountId || ownedAccountId) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {managedAccountId && (
                <>
                  <DropdownMenuItem asChild>
                    <Link
                      to="/accounts/$accountId/members"
                      params={{ accountId: managedAccountId }}
                    >
                      <Users aria-hidden />
                      {t("nav.members")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link
                      to="/accounts/$accountId/workspaces"
                      params={{ accountId: managedAccountId }}
                    >
                      <LayoutGrid aria-hidden />
                      {t("nav.workspaces")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link
                      to="/accounts/$accountId/billing"
                      params={{ accountId: managedAccountId }}
                    >
                      <CreditCard aria-hidden />
                      {t("nav.billing")}
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
              {ownedAccountId && (
                <DropdownMenuItem asChild>
                  <Link to="/accounts/$accountId/settings" params={{ accountId: ownedAccountId }}>
                    <Building2 aria-hidden />
                    {t("nav.account")}
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut aria-hidden className="rtl:rotate-180" />
          {t("nav.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
