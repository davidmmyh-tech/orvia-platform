import * as React from "react"
import { fieldClasses } from "../../lib/field-classes"
import { cn } from "../../lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full selection:bg-primary selection:text-primary-foreground",
        fieldClasses,
        className
      )}
      {...props}
    />
  )
}

export { Input }
