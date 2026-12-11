import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"
import { Slot } from "radix-ui"

/**
 * Status pills from design/Components.dc.html: full radius, 13px semibold, one tone per
 * meaning. info: working, queued, edited. ok: approved, live, done. warn: needs review.
 * bad: rejected, failed. off: not started, disabled, changes requested.
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-3 py-[5px] text-[13px] leading-tight font-semibold whitespace-nowrap transition-[color,box-shadow] focus-visible:outline-2 focus-visible:outline-primary [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        info: "bg-tone-info text-tone-info-foreground",
        ok: "bg-tone-ok text-tone-ok-foreground",
        warn: "bg-tone-warn text-tone-warn-foreground",
        bad: "bg-tone-bad text-tone-bad-foreground",
        off: "bg-tone-off text-tone-off-foreground",
        /** Eyebrow label above a heading (yellow chip). */
        chip: "bg-chip-bg text-chip-fg",
        outline: "border-border text-foreground [a&]:hover:bg-subtle",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
)

function Badge({
  className,
  variant = "info",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
