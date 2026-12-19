/**
 * The look of every text field, textarea and select trigger (design/Components.dc.html,
 * "Fields and controls"). The 2px borders are drawn as a 1px border plus a 1px inset
 * shadow, so focusing or failing a field never shifts the layout.
 */
export const fieldClasses = [
  "min-w-0 rounded-lg border border-input bg-card px-3.5 text-[15px] text-foreground outline-none",
  "transition-[border-color,box-shadow] placeholder:text-muted-foreground",
  "focus-visible:border-primary focus-visible:shadow-[inset_0_0_0_1px_var(--primary),0_0_0_4px_var(--orvistra-focus-ring)]",
  "aria-invalid:border-error aria-invalid:shadow-[inset_0_0_0_1px_var(--orvistra-error-text)]",
  "aria-invalid:focus-visible:border-error aria-invalid:focus-visible:shadow-[inset_0_0_0_1px_var(--orvistra-error-text),0_0_0_4px_var(--orvistra-focus-ring)]",
  "disabled:cursor-not-allowed disabled:bg-subtle disabled:text-disabled-foreground",
].join(" ");
