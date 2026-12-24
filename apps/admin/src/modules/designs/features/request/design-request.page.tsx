import { CURRENCY, formatMoney } from "@orvistra/content";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@orvistra/api-client";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import { STATUS_LABELS, STATUS_TONE } from "../../shared/design-labels";
import {
  designPictureUrl,
  designRequestQuery,
  type StaffDesignRequest,
} from "../../shared/designs.service";
import {
  AcceptDesignDialog,
  DeclineDesignDialog,
  ReleaseDesignDialog,
  ReviewDesignButton,
} from "./design-actions";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }) : "—";
const PAGE_NAMES: Record<string, string> = {
  home: "Home",
  products: "Products list",
  product: "Product page",
  about: "About",
  contact: "Contact",
  cart: "Cart and checkout",
};

/**
 * One design request (sites/custom-designs.md): what the merchant asked for and sent, where it
 * stands, and the action its status allows (the API says which). Staff admins only. UI only.
 */
export function DesignRequestPage({
  requestId,
  back,
  accountLink,
}: {
  requestId: string;
  back: ReactNode;
  accountLink: (accountId: string, children: ReactNode) => ReactNode;
}) {
  const request = useQuery(designRequestQuery(requestId));
  if (request.isPending) return <PageLoader label="Loading the request…" />;
  if (request.isError) {
    const gone = request.error instanceof ApiError && request.error.status === 404;
    return (
      <section className="space-y-4">
        {back}
        <Alert variant={gone ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {gone
                ? "No such request: it was deleted with its workspace, or the link is wrong."
                : `The request could not be read. ${errorText(request.error)}`}
            </span>
            {!gone && (
              <Button variant="outline" size="sm" onClick={() => void request.refetch()}>
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </section>
    );
  }
  const r = request.data;
  return (
    <section className="space-y-8">
      <div className="space-y-2">
        {back}
        <h1 className="font-display text-3xl font-semibold">
          <bdi>{r.workspaceName}</bdi>
        </h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={STATUS_TONE[r.status]}>{STATUS_LABELS[r.status]}</Badge>
          {r.stuck && <Badge variant="bad">Stuck</Badge>}
          <span className="text-muted-foreground">since {when(r.statusSince)}</span>
        </p>
      </div>

      <Actions request={r} />

      <dl className="grid gap-4 rounded-2xl border border-border p-5 text-sm sm:grid-cols-2">
        <Item label="Account">
          {accountLink(r.accountId, <bdi>{r.ownerName ?? "Its owner"}</bdi>)}
        </Item>
        <Item label="Store">
          {r.storeSlug ? <bdi dir="ltr">{r.storeSlug}</bdi> : "No address yet"}
        </Item>
        <Item label="Sent by">
          {r.requestedByName ? <bdi>{r.requestedByName}</bdi> : "A person since deleted"}
        </Item>
        <Item label="Sent">{when(r.createdAt)}</Item>
        <Item label="Free designs left">{r.freeDesignsLeft.toLocaleString("en")}</Item>
        <Item label="Price">
          {r.paidWith === "free"
            ? "A free design"
            : r.price === null
              ? "Not set yet"
              : formatMoney(r.price, CURRENCY, "en")}
          {r.priceReason && (
            <span className="block text-muted-foreground">
              Reason: <bdi>{r.priceReason}</bdi>
            </span>
          )}
        </Item>
        {r.payBy && <Item label="Cancelled if not paid by">{when(r.payBy)}</Item>}
        {r.deliverBy && <Item label="Delivered by itself on">{when(r.deliverBy)}</Item>}
        {r.templateKey && <Item label="Template">{<bdi dir="ltr">{r.templateKey}</bdi>}</Item>}
        {r.declineReason && <Item label="Declined because">{<bdi>{r.declineReason}</bdi>}</Item>}
        <Item label="Pages that matter most">
          {r.pages.length ? r.pages.map((p) => PAGE_NAMES[p] ?? p).join(" · ") : "None chosen"}
        </Item>
        <Item label="Notes" wide>
          {r.notes ? <bdi className="whitespace-pre-wrap">{r.notes}</bdi> : "None"}
        </Item>
        {r.changes && (
          <Item label={`Changes asked ${when(r.changesAt)}`} wide>
            <bdi className="whitespace-pre-wrap">{r.changes}</bdi>
          </Item>
        )}
      </dl>

      <References request={r} />
    </section>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function Actions({ request }: { request: StaffDesignRequest }) {
  if (!request.canReview && !request.canAccept && !request.canDecline && !request.canRelease)
    return null;
  return (
    <div className="flex flex-wrap gap-2">
      {request.canReview && <ReviewDesignButton requestId={request.id} />}
      {request.canAccept && <AcceptDesignDialog request={request} />}
      {request.canRelease && <ReleaseDesignDialog request={request} />}
      {request.canDecline && <DeclineDesignDialog requestId={request.id} />}
    </div>
  );
}

function References({ request }: { request: StaffDesignRequest }) {
  const rounds = [0, 1].map((round) => request.references.filter((ref) => ref.round === round));
  return (
    <section aria-labelledby="design-references" className="space-y-4">
      <h2 id="design-references" className="text-lg font-semibold">
        References
      </h2>
      {rounds.map(
        (refs, round) =>
          refs.length > 0 && (
            <div key={round} className="space-y-2">
              {round === 1 && <h3 className="font-medium">With the changes</h3>}
              <ul className="grid gap-3 sm:grid-cols-2">
                {refs.map((ref) => (
                  <li key={ref.id} className="flex gap-3 rounded-xl border border-border p-3">
                    {ref.pictureId ? (
                      <a
                        href={designPictureUrl(request.id, ref.pictureId, false)}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0"
                      >
                        <img
                          src={designPictureUrl(request.id, ref.pictureId)}
                          alt="The merchant's reference"
                          width={96}
                          height={96}
                          className="size-24 rounded-lg border object-cover"
                        />
                      </a>
                    ) : ref.pictureRemoved ? (
                      <span className="flex size-24 shrink-0 items-center justify-center rounded-lg border bg-subtle text-center text-[13px] text-muted-foreground">
                        Picture deleted
                      </span>
                    ) : null}
                    <span className="min-w-0 space-y-1 text-sm">
                      <bdi className="block whitespace-pre-wrap">{ref.note}</bdi>
                      {ref.url && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer nofollow"
                          className="block truncate text-brand-text underline-offset-2 hover:underline"
                          dir="ltr"
                        >
                          {ref.url}
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ),
      )}
    </section>
  );
}
