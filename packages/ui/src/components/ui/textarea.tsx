import * as React from "react"
import { fieldClasses } from "../../lib/field-classes"
import { cn } from "../../lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full py-2.5 leading-normal",
        fieldClasses,
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
