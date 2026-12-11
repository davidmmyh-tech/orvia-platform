import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"
import { Slot } from "radix-ui"

/**
 * Buttons from design/Components.dc.html: 10px radius, semibold, heights 36 / 44 / 52.
 * Hover darkens filled buttons; disabled is a flat grey, not a faded color.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-[filter,background-color,color,box-shadow] outline-none focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:pointer-events-none aria-invalid:outline-error [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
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
        className: "disabled:border-transparent disabled:bg-disabled disabled:text-disabled-foreground",
      },
      { variant: ["ghost", "link"], className: "disabled:text-disabled-foreground" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
