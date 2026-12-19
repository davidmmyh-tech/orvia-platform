import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@orvistra/ui/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Lock, Plus, ShoppingCart } from "lucide-react";
import { useOnSale } from "./add-ons-query";
import { addBlockedBy } from "./limits";
import { Fragment } from "react";
import { useT } from "./i18n";
import type { Me } from "./session";

type Workspace = Me["workspaces"][number];

/** The workspace's first letter on a tile: its mark until workspaces have logos. */
function WorkspaceTile({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-md bg-primary font-display font-bold text-primary-foreground ${size === "sm" ? "size-6 text-xs" : "size-7 text-sm"}`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** The account "Add workspace" adds to: the current one if the user manages it, else the one they own. */
export function addTarget(me: Me, currentAccountId: string | null): string | null {
  const manages = (id: string | null) =>
    me.accounts.some((a) => a.id === id && a.role !== "member");
  if (manages(currentAccountId)) return currentAccountId;
  return me.accounts.find((a) => a.role === "owner")?.id ?? null;
}

/**
 * The top bar's workspace menu. Workspaces are tenants: each has its own data and work, and
 * switching is navigation, with no server state. Grouped by account, the one the user owns first.
 * "Add workspace" opens the add dialog on the account's workspaces page (owner and admins); at the
 * plan's limit the owner gets "Buy more workspaces" instead (while they are on sale), and admins nothing.
 */
export function WorkspaceMenu({ me, currentId }: { me: Me; currentId: string | null }) {
  const { t } = useT();
  const current: Workspace | null = me.workspaces.find((w) => w.id === currentId) ?? null;
  const addTo = addTarget(me, current?.accountId ?? null);
  const target = me.accounts.find((a) => a.id === addTo);
  const blocked = target ? addBlockedBy(target, "workspaces") : null;
  const owner = blocked === "limit" && target?.role === "owner";
  // Offered only while workspaces are on sale to the account.
  const buyMore = useOnSale(addTo ?? "", "workspaces", owner) && owner;
  const canAdd = addTo !== null && blocked === null;
  if (me.workspaces.length === 0 && !addTo) return null;

  const accounts = [...me.accounts]
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"))
    .filter((a) => me.workspaces.some((w) => w.accountId === a.id));
  const role = current && me.accounts.find((a) => a.id === current.accountId)?.role;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("nav.switchWorkspace")}
        className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-start outline-none hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary data-[state=open]:bg-subtle"
      >
        {current ? (
          <>
            <WorkspaceTile name={current.name} />
            <span className="truncate text-sm font-semibold">{current.name}</span>
            {role && (
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {t(`nav.role.${role}`)}
              </span>
            )}
          </>
        ) : (
          <span className="text-sm font-semibold text-muted-foreground">
            {t("nav.switchWorkspace")}
          </span>
        )}
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {accounts.map((account, index) => (
          <Fragment key={account.id}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                {account.role === "owner"
                  ? t("nav.yourAccount")
                  : account.ownerName
                    ? t("nav.sharedBy", { name: account.ownerName })
                    : t("nav.sharedAccount")}
              </DropdownMenuLabel>
              {me.workspaces
                .filter((w) => w.accountId === account.id)
                .map((workspace) => (
                  <DropdownMenuItem key={workspace.id} asChild>
                    <Link
                      to="/w/$workspaceId"
                      params={{ workspaceId: workspace.id }}
                      aria-current={workspace.id === currentId ? "page" : undefined}
                    >
                      <WorkspaceTile name={workspace.name} size="sm" />
                      <span className="truncate">{workspace.name}</span>
                      {workspace.locked && (
                        <Lock
                          aria-label={t("nav.locked")}
                          className="size-3.5 text-muted-foreground"
                        />
                      )}
                      {workspace.id === currentId && (
                        <Check aria-hidden className="ms-auto text-primary" />
                      )}
                    </Link>
                  </DropdownMenuItem>
                ))}
            </DropdownMenuGroup>
          </Fragment>
        ))}
        {addTo && (canAdd || buyMore) && (
          <>
            {accounts.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem asChild>
              {canAdd ? (
                <Link
                  to="/accounts/$accountId/workspaces"
                  params={{ accountId: addTo }}
                  search={{ add: true }}
                >
                  <span
                    aria-hidden
                    className="flex size-6 items-center justify-center rounded-md border border-dashed border-border"
                  >
                    <Plus className="size-3.5" />
                  </span>
                  {t("nav.addWorkspace")}
                </Link>
              ) : (
                <Link
                  to="/accounts/$accountId/billing"
                  params={{ accountId: addTo }}
                  search={{ buy: "workspaces" }}
                >
                  <span
                    aria-hidden
                    className="flex size-6 items-center justify-center rounded-md border border-dashed border-border"
                  >
                    <ShoppingCart className="size-3.5" />
                  </span>
                  {t("nav.buyWorkspaces")}
                </Link>
              )}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
