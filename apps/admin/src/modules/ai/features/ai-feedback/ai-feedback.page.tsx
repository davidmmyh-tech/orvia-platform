import { DatePicker } from "@orvistra/ui/app/date-picker";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { ReactNode } from "react";
import { errorText } from "@/lib/error-text";
import type { FeedbackFilter, FeedbackItem } from "../../shared/ai-feedback.service";
import { KIND, KINDS, RATING, REASON, REASONS, STATUS, when } from "../../shared/feedback-labels";
import { goodShare } from "./ai-feedback.schema";
import { useAiFeedback } from "./use-ai-feedback";

const ALL = "all";

type Props = {
  filter: FeedbackFilter;
  onFilter: (next: FeedbackFilter) => void;
  /** Opens an item: the route decides how (a dialog over the list). */
  onOpen: (item: FeedbackItem) => void;
};

/**
 * Feedback people gave on outputs (output-feedback.md): the numbers per model and action, then
 * every item, newest first. Staff read and decide; feedback changes no setting by itself.
 */
export function AiFeedbackPage({ filter, onFilter, onOpen }: Props) {
  const page = useAiFeedback(filter);
  const data = page.list.data;
  const set = (patch: Partial<FeedbackFilter>) => onFilter({ ...filter, page: undefined, ...patch });
  const choice = <K extends keyof FeedbackFilter>(key: K, label: string, all: string, options: Array<[string, string]>): ReactNode => (
    <div className="space-y-1.5">
      <Label htmlFor={`filter-${key}`}>{label}</Label>
      <Select value={(filter[key] as string | undefined) ?? ALL} onValueChange={(value) => set({ [key]: value === ALL ? undefined : value } as Partial<FeedbackFilter>)}>
        <SelectTrigger id={`filter-${key}`} className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{all}</SelectItem>
          {options.map(([value, text]) => (
            <SelectItem key={value} value={value}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
  // A model or action in the address stays choosable even when the numbers no longer list it.
  const withCurrent = (values: string[], current: string | undefined) => (current && !values.includes(current) ? [...values, current] : values);

  return (
    <section className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">AI feedback</h1>
        <p className="text-muted-foreground">What people rated and reported. It changes no setting by itself: you read it and decide. Notes are removed after 12 months.</p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="filter-from">From</Label>
          <DatePicker id="filter-from" value={filter.from ?? ""} max={filter.to} clearable placeholder="Any day" onChange={(value) => set({ from: value || undefined })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filter-to">To</Label>
          <DatePicker id="filter-to" value={filter.to ?? ""} min={filter.from} clearable placeholder="Any day" onChange={(value) => set({ to: value || undefined })} />
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">By model and action</h2>
        <p className="text-sm text-muted-foreground">{filter.from || filter.to ? "Over the days chosen (UTC)." : "Over the last 30 days."} Credits per good rating compares what a good output costs with each model.</p>
        {page.numbers.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(page.numbers.error)}</AlertDescription>
          </Alert>
        )}
        <Table aria-busy={page.numbers.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Good</TableHead>
              <TableHead>Not good</TableHead>
              <TableHead>Reports, by reason</TableHead>
              <TableHead>With notes</TableHead>
              <TableHead>Credits per good rating</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.numbers.isPending && <TableLoadingRows columns={7} />}
            {page.numbers.data?.rows.length === 0 && <TableEmpty colSpan={7} title="No feedback in these days." />}
            {page.numbers.data?.rows.map((row) => {
              const share = goodShare(row.good, row.notGood);
              return (
                <TableRow key={`${row.model}:${row.action}`}>
                  <TableRowHeader>{row.model ?? "Unknown"}</TableRowHeader>
                  <TableCell>{row.action}</TableCell>
                  <TableCell>{share === null ? row.good : `${row.good} (${share}%)`}</TableCell>
                  <TableCell>{row.notGood}</TableCell>
                  <TableCell>{row.reports === 0 ? "None" : row.reasons.map((reason) => `${REASON[reason.reason]}: ${reason.count}`).join("; ")}</TableCell>
                  <TableCell>{row.notes}</TableCell>
                  <TableCell>{row.creditsPerGood ?? "No good rating yet"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Every item</h2>
        <div className="flex flex-wrap items-end gap-4">
          {choice("rating", "Rating", "All ratings", [["good", RATING.good.label], ["not_good", RATING.not_good.label]])}
          {choice("reportReason", "Report reason", "All reasons", REASONS.map((reason) => [reason, REASON[reason]]))}
          {choice("kind", "What was rated", "Everything", KINDS.map((kind) => [kind, KIND[kind]]))}
          {choice("status", "Status", "All statuses", [["new", STATUS.new.label], ["reviewed", STATUS.reviewed.label]])}
          {choice("model", "Model", "All models", withCurrent(page.options.models, filter.model).map((model) => [model, model]))}
          {choice("action", "Action", "All actions", withCurrent(page.options.actions, filter.action).map((action) => [action, action]))}
          {filter.workspaceId && (
            <Button variant="outline" onClick={() => set({ workspaceId: undefined })}>
              One workspace only: show all
            </Button>
          )}
        </div>
        {page.list.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(page.list.error)}</AlertDescription>
          </Alert>
        )}
        <Table aria-busy={page.list.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Given</TableHead>
              <TableHead>Workspace</TableHead>
              <TableHead>What</TableHead>
              <TableHead>Model</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Report</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Open</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.list.isPending && <TableLoadingRows columns={10} />}
            {data?.items.length === 0 && <TableEmpty colSpan={10} title="No feedback matches." />}
            {data?.items.map((item) => (
              <TableRow key={item.id}>
                <TableRowHeader>{when(item.createdAt)}</TableRowHeader>
                <TableCell>
                  {filter.workspaceId ? (
                    item.workspaceName
                  ) : (
                    <Button variant="link" className="h-auto p-0" onClick={() => set({ workspaceId: item.workspaceId })}>
                      {item.workspaceName}
                    </Button>
                  )}
                </TableCell>
                <TableCell>{KIND[item.outputKind]}</TableCell>
                <TableCell>{item.model ?? "Unknown"}</TableCell>
                <TableCell>{item.role ? `${item.action}, ${item.role}` : item.action}</TableCell>
                <TableCell>
                  <Badge variant={RATING[item.rating].tone}>{RATING[item.rating].label}</Badge>
                </TableCell>
                <TableCell>{item.reportReason ? REASON[item.reportReason] : "None"}</TableCell>
                <TableCell className="max-w-64 truncate">{item.notesStart ?? "None"}</TableCell>
                <TableCell>
                  <Badge variant={STATUS[item.status].tone}>{STATUS[item.status].label}</Badge>
                </TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => onOpen(item)}>
                    Open
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data && page.pages > 1 && (
          <div className="flex items-center justify-end gap-3">
            <span className="text-sm text-muted-foreground">{`Page ${data.page} of ${page.pages}`}</span>
            <Button variant="outline" size="sm" disabled={data.page <= 1} onClick={() => onFilter({ ...filter, page: data.page - 1 })}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={data.page >= page.pages} onClick={() => onFilter({ ...filter, page: data.page + 1 })}>
              Next
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
