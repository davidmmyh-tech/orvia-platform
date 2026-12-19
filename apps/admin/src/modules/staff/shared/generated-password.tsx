import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useState } from "react";

/** A password the API generated. It exists only in this view: once closed, it cannot be shown again. */
export function GeneratedPassword({ password }: { password: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Alert>
      <AlertTitle>Password, shown once</AlertTitle>
      <AlertDescription className="space-y-3">
        <div className="flex items-center gap-2">
          <code
            dir="ltr"
            className="rounded bg-muted px-2 py-1 font-mono text-base"
            data-testid="generated-password"
          >
            {password}
          </code>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <p>{"Copy it now and pass it on directly. It can't be shown again."}</p>
      </AlertDescription>
    </Alert>
  );
}
