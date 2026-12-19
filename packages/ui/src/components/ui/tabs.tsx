"use client";

import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "../../lib/utils";

/*
 * shadcn's tabs, restyled to the tabs of design/Components.dc.html: a row under a 1px line, each
 * tab 44px tall in 15px semibold, the chosen one in the text colour with a 2px blue line under
 * it. For the parts of a page. Radix handles arrows, Home and End, and flips them in a
 * right-to-left page. A long row scrolls sideways. The row's line is drawn inside it (an inset
 * shadow) and each tab's own line over it: nothing reaches outside the row, which would make it
 * scroll up and down by a pixel.
 */

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-5", className)} {...props} />;
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List data-slot="tabs-list" className={cn("flex max-w-full gap-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]", className)} {...props} />;
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-t-md border-b-2 border-transparent px-0.5 text-[15px] font-semibold text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-4 focus-visible:ring-focus disabled:pointer-events-none disabled:text-disabled-foreground data-[state=active]:border-primary data-[state=active]:text-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn("outline-none", className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
