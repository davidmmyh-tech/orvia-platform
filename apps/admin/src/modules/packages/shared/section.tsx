import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Pencil } from "lucide-react";
import type { ReactNode } from "react";

/** A section: a locked summary until Edit; one section is open at a time. */
export function Section({ title, open, locked, onEdit, children, summary }: { title: string; open: boolean; locked: boolean; onEdit: () => void; children: ReactNode; summary: ReactNode }) {
  return (
    <Card className={open ? "border-2 border-primary" : undefined}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {!open && (
          <Button type="button" variant="outline" size="sm" aria-label={`Edit ${title}`} disabled={locked} onClick={onEdit}>
            <Pencil aria-hidden />
            Edit
          </Button>
        )}
      </CardHeader>
      <CardContent>{open ? children : summary}</CardContent>
    </Card>
  );
}

export function SectionButtons({ pending, onCancel }: { pending: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-2">
      <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" loading={pending}>
        Save
      </Button>
    </div>
  );
}

export function Summary({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const orEmpty = (text: string) => text || <span className="text-muted-foreground italic">Empty</span>;
