import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { logoutAll } from "../../shared/settings.service";

/** Ends every session, this one too, then goes to sign-in. Waits for the API. */
export function SignOutEverywhereCard({ onSignedOut }: { onSignedOut: () => void }) {
  const { t } = useT();
  const signOut = useMutation({
    mutationFn: logoutAll,
    onSuccess: () => {
      queryClient.clear();
      onSignedOut();
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{t("settings.everywhere.title")}</h2>
        </CardTitle>
        <CardDescription>{t("settings.everywhere.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {signOut.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(signOut.error))}</AlertDescription>
          </Alert>
        )}
        <Button variant="outline" loading={signOut.isPending} onClick={() => signOut.mutate()}>
          {t("settings.everywhere.button")}
        </Button>
      </CardContent>
    </Card>
  );
}
