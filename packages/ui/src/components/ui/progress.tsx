"use client"

import * as React from "react"
import { cn } from "../../lib/utils"
import { Progress as ProgressPrimitive } from "radix-ui"

/**
 * shadcn's progress bar. The fill is sized by width, not moved with a transform, so it starts
 * from the right in Arabic without a second rule. `tone` colours a bar that is nearly or fully used.
 */
function Progress({
  className,
  value,
  tone = "default",
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  tone?: "default" | "warn" | "error"
}) {
  const filled = Math.min(100, Math.max(0, value ?? 0))
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={filled}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-border", className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        data-tone={tone}
        className="h-full rounded-full bg-primary transition-[width] data-[tone=error]:bg-error data-[tone=warn]:bg-tone-warn-foreground"
        style={{ width: `${filled}%` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
