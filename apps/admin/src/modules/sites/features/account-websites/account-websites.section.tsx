import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { accountWebsitesQuery } from "../../shared/sites-queries";
import type { WorkspaceWebsiteRow } from "../../shared/sites.service";
import { STATE_LABELS, STATE_TONE } from "../../shared/store-labels";
import { GiveWebsiteDialog } from "./give-website.dialog";


/** Where a workspace's website comes from, in words. */
function websiteText(row: WorkspaceWebsiteRow): string {
  if (row.website.on && row.website.given) return "Switched on, and given by staff";
  if (row.website.on) return "Switched on";
  if (row.website.given) return "Given by staff";
  return "None";
}

/**
 * An account's workspaces with their websites and stores, on its admin page (sites/store.md):
 * each store's address and state, and giving one workspace a website or taking it back.
 */
export function AccountWebsitesSection({ accountId }: { accountId: string }) {
  const websites = useQuery(accountWebsitesQuery(accountId));
  const rows = websites.data?.workspaces;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Websites and stores</h2>
      {websites.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {errorText(websites.error)}
            <Button variant="outline" size="sm" onClick={() => websites.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <Table aria-busy={websites.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Workspace</TableHead>
              <TableHead>Website</TableHead>
              <TableHead>Store address</TableHead>
              <TableHead>Store</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {websites.isPending && <TableLoadingRows columns={5} />}
            {rows?.length === 0 && <TableEmpty colSpan={5} title="No workspaces." description="The account has no workspace yet, so no store." />}
            {rows?.map((row) => (
              <TableRow key={row.workspaceId}>
                <TableRowHeader>
                  {row.workspaceName}
                  {row.locked && (
                    <Badge variant="warn" className="ms-2">
                      Locked
                    </Badge>
                  )}
                </TableRowHeader>
                <TableCell>
                  {websiteText(row)}
                  {(row.website.on || row.website.given) && !row.has && <span className="block text-[13px] text-muted-foreground">Not counted now: no paid plan, or the workspace is locked.</span>}
                </TableCell>
                <TableCell>{row.slug ?? "Not set up"}</TableCell>
                <TableCell>
                  <Badge variant={STATE_TONE[row.state]}>{STATE_LABELS[row.state]}</Badge>
                </TableCell>
                <TableCell className="text-end">
                  <GiveWebsiteDialog accountId={accountId} workspaceId={row.workspaceId} workspaceName={row.workspaceName} given={!row.website.given} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
