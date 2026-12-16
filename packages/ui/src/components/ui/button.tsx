"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"
import { Slot } from "radix-ui"
import { LoaderCircle } from "lucide-react"

/**
 * Buttons from design/Components.dc.html: 10px radius, semibold, heights 36 / 44 / 52.
 * Hover darkens filled buttons; disabled is a flat grey, not a faded color.
 * Loading (`loading`) keeps the variant's color, shows a spinner in place of the button's own icon,
 * and blocks clicks and form submits until it ends. `spinIcon` turns the button's own icon instead:
 * only for an icon that is itself a circle of arrows (a refresh).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-[filter,background-color,color,box-shadow] outline-none focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:pointer-events-none aria-invalid:outline-error aria-busy:not-data-spin-icon:[&>svg:not([data-slot=button-spinner])]:hidden aria-busy:data-spin-icon:[&>svg]:animate-spin aria-busy:motion-reduce:[&>svg]:animate-none [&>[data-slot=button-spinner]]:animate-spin [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /** The one main action of a screen. */
        default: "bg-primary text-primary-foreground hover:brightness-[0.88]",
        /** A standout action on dark or brand grounds (yellow). */
        highlight: "bg-brand-yellow text-on-yellow hover:brightness-[0.88]",
        /** Strong neutral action (ink on light, white on dark). */
        dark: "bg-foreground text-background hover:brightness-[0.88]",
        /** Every other action: the sheet's "Secondary". */
        outline: "border border-border bg-card text-foreground hover:bg-subtle",
        /** Soft fill, for actions inside dense lists. */
        secondary: "bg-subtle text-foreground hover:brightness-[0.96]",
        ghost: "text-brand-text hover:bg-subtle",
        destructive: "bg-destructive text-white hover:brightness-[0.88]",
        link: "text-brand-text underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-[18px] text-sm has-[>svg]:px-4",
        xs: "h-7 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3 text-[13px] has-[>svg]:px-2.5",
        lg: "h-13 px-6 text-base has-[>svg]:px-5",
        icon: "size-11",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9",
        "icon-lg": "size-13",
      },
    },
    compoundVariants: [
      // Disabled looks the same in every variant (the sheet's disabled row).
      {
        variant: ["default", "highlight", "dark", "outline", "secondary", "destructive"],
        className: "disabled:not-aria-busy:border-transparent disabled:not-aria-busy:bg-disabled disabled:not-aria-busy:text-disabled-foreground",
      },
      { variant: ["ghost", "link"], className: "disabled:not-aria-busy:text-disabled-foreground" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Once shown, the busy state lasts at least this long: a fast answer still shows the spinner turn. */
export const MIN_BUSY_MS = 500

/**
 * `loading`, held for at least MIN_BUSY_MS from when it started. Without it, an action that answers
 * in a few milliseconds (a local refresh) only flashes the spinner, and reads as nothing happening.
 */
function useHeldLoading(loading: boolean): boolean {
  // run counts the starts: each new start restarts the minimum, even inside an earlier hold.
  const [cycle, setCycle] = React.useState({ wasLoading: false, held: false, minDone: true, run: 0 })
  // Follow the prop during render (React's pattern for state derived from props).
  if (loading && !cycle.wasLoading) setCycle((c) => ({ wasLoading: true, held: true, minDone: false, run: c.run + 1 }))
  else if (!loading && cycle.wasLoading) setCycle((c) => ({ ...c, wasLoading: false }))
  else if (!loading && cycle.held && cycle.minDone) setCycle((c) => ({ ...c, held: false }))
  React.useEffect(() => {
    if (!cycle.held || cycle.minDone) return
    const timer = setTimeout(() => setCycle((c) => ({ ...c, minDone: true })), MIN_BUSY_MS)
    return () => clearTimeout(timer)
  }, [cycle.run, cycle.held, cycle.minDone])
  return loading || (cycle.held && !cycle.minDone)
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  spinIcon = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Working on it: a spinner takes the icon's place, the button stays its color and cannot be pressed. */
    loading?: boolean
    /** While loading, turn the button's own icon instead of showing the spinner. Only for a circular icon (a refresh). */
    spinIcon?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"
  const busy = useHeldLoading(loading)

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      data-spin-icon={spinIcon || undefined}
      {...props}
    >
      {busy && !spinIcon && <LoaderCircle data-slot="button-spinner" aria-hidden />}
      <Slot.Slottable>{children}</Slot.Slottable>
    </Comp>
  )
}

export { Button, buttonVariants }
