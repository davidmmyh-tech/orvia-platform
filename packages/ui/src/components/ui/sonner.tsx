"use client"

import type { CSSProperties } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useTheme } from "../app/theme-switch"

/**
 * Where toasts show (design/Components.dc.html, toast): a bar in the ink colour with the ground's
 * text, the opposite of the page in both themes, with its action as a link. Rendered once by an
 * app, at the end of the page it is on: bottom, on the side text ends. `dir` and the close
 * button's and the region's names come from the app, which knows the language.
 */
function Toaster({ dir, closeLabel, regionLabel, ...props }: Omit<ToasterProps, "theme" | "dir"> & { dir: "ltr" | "rtl"; closeLabel: string; regionLabel: string }) {
  const theme = useTheme()
  return (
    <Sonner
      theme={theme}
      dir={dir}
      position={dir === "rtl" ? "bottom-left" : "bottom-right"}
      closeButton
      containerAriaLabel={regionLabel}
      className="toaster group"
      toastOptions={{
        closeButtonAriaLabel: closeLabel,
        classNames: {
          toast: "!items-center !gap-3.5 !rounded-xl !border-0 !px-4 !py-3 !font-sans !text-sm !font-medium !shadow-lg",
          description: "!text-[13px] !font-normal !text-inherit !opacity-80",
          actionButton: "!min-h-9 !rounded-lg !bg-transparent !px-2.5 !text-sm !font-semibold !text-toast-link focus-visible:!outline-2 focus-visible:!outline-toast-link",
          closeButton: "!border-0 !bg-foreground !text-background",
        },
      }}
      style={
        {
          "--normal-bg": "var(--foreground)",
          "--normal-text": "var(--background)",
          "--normal-border": "transparent",
          "--border-radius": "var(--radius-xl)",
        } as CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
export { toast } from "sonner"
