"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { Slot } from "radix-ui"
import { cn } from "../../lib/utils"

/*
 * Tables from design/Tables.dc.html: a 16px-radius bordered card, a tinted header row
 * (12px semibold, muted), 14/16px cells (9/16px compact), a 1px line between rows, no row
 * hover. Quick actions are icon buttons with a label (TableActions, TableAction).
 *
 * Variants on the sheet and how to build them:
 * 1. Standard: Table, then TableActions in the last column (header text-end).
 * 2. Selectable rows: <TableRow selected>, with TableBulkBar above the table.
 * 3. Sortable and compact: <Table density="compact">, TableSortHead for sortable columns.
 * 4. Progress and totals: TableFooter for the totals row.
 * 5. Empty: TableEmpty as the only body row.
 * 6. Loading: <Table aria-busy> with TableLoadingRows.
 * 7. Phones: below 640px rows become cards: <Table cardsBelowSm> and TableCards / TableCard.
 */

type Density = "default" | "compact"

function Table({
  className,
  density = "default",
  cardsBelowSm = false,
  ...props
}: React.ComponentProps<"table"> & {
  density?: Density
  /** Hide the table below 640px, where TableCards take its place. */
  cardsBelowSm?: boolean
}) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        "relative w-full overflow-x-auto rounded-table border border-border bg-card",
        cardsBelowSm && "hidden sm:block"
      )}
    >
      <table
        data-slot="table"
        data-density={density}
        className={cn(
          "group/table w-full border-separate border-spacing-0 text-sm text-foreground",
          className
        )}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={className} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&>tr:last-child>*]:border-b-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "font-bold [&>tr>*]:border-t [&>tr>*]:border-b-0 [&>tr>*]:border-border [&>tr>*]:bg-table-head",
        className
      )}
      {...props}
    />
  )
}

function TableRow({
  className,
  selected,
  ...props
}: React.ComponentProps<"tr"> & {
  /** A selected row is tinted (bulk selection). */
  selected?: boolean
}) {
  return (
    <tr
      data-slot="table-row"
      data-state={selected ? "selected" : undefined}
      className={cn("data-[state=selected]:[&>*]:bg-row-selected", className)}
      {...props}
    />
  )
}

const headClassName =
  "border-b border-border bg-table-head px-4 py-3 text-start align-middle text-xs font-semibold whitespace-nowrap text-muted-foreground"

function TableHead({ className, scope = "col", ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      scope={scope}
      className={cn(headClassName, className)}
      {...props}
    />
  )
}

const cellClassName =
  "border-b border-border px-4 py-3.5 text-start align-middle group-data-[density=compact]/table:py-[9px]"

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn(cellClassName, className)} {...props} />
}

/** The cell that names its row (first column): a row header for screen readers, styled as a cell. */
function TableRowHeader({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-row-header"
      scope="row"
      className={cn(cellClassName, "font-normal", className)}
      {...props}
    />
  )
}

type SortDirection = "ascending" | "descending" | "none"

/** A sortable column header: the whole label is a button, and aria-sort says the current order. */
function TableSortHead({
  className,
  direction,
  onSort,
  children,
  ...props
}: Omit<React.ComponentProps<"th">, "onClick"> & {
  direction: SortDirection
  onSort: () => void
}) {
  const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ArrowUpDown
  return (
    <TableHead aria-sort={direction} className={className} {...props}>
      <button
        type="button"
        onClick={onSort}
        className="inline-flex min-h-6 items-center gap-1 rounded-sm font-semibold text-inherit outline-none focus-visible:outline-2 focus-visible:outline-primary"
      >
        {children}
        <Icon aria-hidden className="size-3.5" />
      </button>
    </TableHead>
  )
}

/** Quick actions at the end of a row. */
function TableActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="table-actions" className={cn("flex justify-end gap-0.5", className)} {...props} />
  )
}

/**
 * An icon-only quick action. The label is its accessible name and its tooltip.
 * positive (approve) is green, negative (suspend, delete) is red, the rest muted.
 * asChild renders a link in its place.
 */
function TableAction({
  className,
  label,
  tone = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & {
  label: string
  tone?: "default" | "positive" | "negative"
  asChild?: boolean
}) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      data-slot="table-action"
      type={asChild ? undefined : "button"}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-lg outline-none group-data-[density=compact]/table:size-9 hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:pointer-events-none disabled:text-disabled-foreground [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-[17px]",
        tone === "positive" && "text-tone-ok-foreground",
        tone === "negative" && "text-tone-bad-foreground",
        tone === "default" && "text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

/** Above a selectable table: the selection count and what can be done with it. */
function TableBulkBar({
  className,
  selectedCount,
  label,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  selectedCount: number
  /** e.g. "2 selected", or a hint while nothing is. */
  label: React.ReactNode
}) {
  const active = selectedCount > 0
  return (
    <div
      data-slot="table-bulk-bar"
      data-state={active ? "active" : "idle"}
      className={cn(
        "flex min-h-14 flex-wrap items-center gap-3 rounded-xl border px-4 py-2",
        active ? "border-primary bg-row-selected" : "border-border bg-card",
        className
      )}
      {...props}
    >
      <span className="font-semibold" aria-live="polite">
        {label}
      </span>
      {children && <div className="ms-auto flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

/** The one row of a table with nothing to show. */
function TableEmpty({
  colSpan,
  icon,
  title,
  description,
  action,
}: {
  colSpan: number
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <tr data-slot="table-empty">
      <td colSpan={colSpan} className="px-6 py-9">
        <div className="flex flex-col items-center gap-2.5 text-center">
          {icon && (
            <span className="flex size-12 items-center justify-center rounded-xl bg-tone-info text-tone-info-foreground [&_svg:not([class*='size-'])]:size-[22px]">
              {icon}
            </span>
          )}
          <span className="font-display text-[17px] font-semibold">{title}</span>
          {description && <span className="text-sm leading-normal text-muted-foreground">{description}</span>}
          {action && <div className="mt-1">{action}</div>}
        </div>
      </td>
    </tr>
  )
}

const skeletonWidths = ["70%", "85%", "50%", "60%", "70%", "40%", "75%", "55%", "55%", "65%", "80%", "45%"]

/** Placeholder rows while a table loads. Set aria-busy on the Table too. */
function TableLoadingRows({ rows = 4, columns }: { rows?: number; columns: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <TableRow key={r} data-slot="table-loading-row">
          {Array.from({ length: columns }, (_, c) => (
            <TableCell key={c}>
              <div
                className={cn("h-3 rounded-md bg-skeleton", c === columns - 1 && columns > 1 && "ms-auto")}
                style={{ width: skeletonWidths[(r * 3 + c) % skeletonWidths.length] }}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

/** Below 640px, the rows of a <Table cardsBelowSm> as cards. */
function TableCards({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul data-slot="table-cards" className={cn("flex flex-col gap-2.5 sm:hidden", className)} {...props} />
  )
}

function TableCard({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="table-card"
      className={cn("flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3.5", className)}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableRowHeader,
  TableSortHead,
  TableActions,
  TableAction,
  TableBulkBar,
  TableEmpty,
  TableLoadingRows,
  TableCards,
  TableCard,
  TableCaption,
  type SortDirection,
}
