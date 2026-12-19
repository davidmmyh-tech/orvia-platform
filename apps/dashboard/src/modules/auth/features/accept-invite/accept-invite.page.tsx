import { errorKeyOf } from "@orvistra/api-client/form";
import { FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import { AuthPage } from "../../shared/auth-page";
import { AuthFooterLink } from "../../shared/auth-links";
import { useAcceptInvite } from "./use-accept-invite";

/** UI only; see useAcceptInvite. */
export function AcceptInvitePage({ onJoined }: { onJoined: (workspaceId: string) => void }) {
  const { t, locale } = useT();
  const invite = useAcceptInvite({ onJoined });
  const { preview } = invite;

  if (invite.mode === "missing" || invite.mode === "failed") {
    return (
      <AuthPage
        title={invite.mode === "failed" ? t("auth.invite.failedTitle") : t("auth.invite.title")}
      >
        <Alert variant="destructive">
          <AlertDescription>
            {invite.mode === "failed" ? t("auth.invite.failed") : t("auth.noToken")}
          </AlertDescription>
        </Alert>
      </AuthPage>
    );
  }

  if (invite.mode === "loading" || !preview) {
    return (
      <AuthPage title={t("auth.invite.title")}>
        {invite.previewError ? (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(invite.previewError))}</AlertDescription>
          </Alert>
        ) : (
          <Loader label={t("auth.invite.loading")} />
        )}
      </AuthPage>
    );
  }

  const workspaces = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(
    preview.workspaces.map((w) => w.name),
  );
  const intro = preview.invitedByName
    ? t("auth.invite.from", { name: preview.invitedByName, workspaces })
    : t("auth.invite.fromNobody", { workspaces });
  const joinLabel = invite.pending ? t("auth.invite.joining") : t("auth.invite.join");
  const { errors: newErrors } = invite.newForm.formState;
  const { errors: existingErrors } = invite.existingForm.formState;

  return (
    <AuthPage title={t("auth.invite.title")}>
      <div className="space-y-4">
        <p>{intro}</p>
        {/* Its own line: a Latin address inside an Arabic sentence breaks apart. */}
        <p className="text-sm">
          <span className="block text-muted-foreground">{t("auth.invite.email")}</span>
          <bdi dir="ltr" className="font-medium break-all">
            {preview.email}
          </bdi>
        </p>

        {invite.mode === "otherUser" && (
          <>
            <Alert>
              <AlertDescription>
                {t("auth.invite.otherUser", { email: invite.signedInEmail ?? "" })}
              </AlertDescription>
            </Alert>
            <Button variant="outline" className="w-full" onClick={invite.signOut}>
              {t("auth.invite.signOut")}
            </Button>
          </>
        )}

        {invite.mode === "signedIn" && (
          <>
            <p className="text-muted-foreground">{t("auth.invite.signedInIntro")}</p>
            {invite.joinError != null && (
              <Alert variant="destructive">
                <AlertDescription>{t(errorKeyOf(invite.joinError))}</AlertDescription>
              </Alert>
            )}
            <Button className="w-full" loading={invite.pending} onClick={invite.joinSignedIn}>
              {joinLabel}
            </Button>
          </>
        )}

        {invite.mode === "existing" && (
          <form className="space-y-4" onSubmit={invite.submitExisting} noValidate>
            <p className="text-muted-foreground">{t("auth.invite.existingIntro")}</p>
            <FormError error={existingErrors.root} />
            <PasswordField
              id="invite-password"
              label={t("auth.field.password")}
              error={existingErrors.password}
              autoComplete="current-password"
              dir="ltr"
              {...invite.existingForm.register("password")}
            />
            <Button type="submit" className="w-full" loading={invite.pending}>
              {joinLabel}
            </Button>
            <AuthFooterLink to="/forgot-password">{t("auth.signIn.forgot")}</AuthFooterLink>
          </form>
        )}

        {invite.mode === "new" && (
          <form className="space-y-4" onSubmit={invite.submitNew} noValidate>
            <p className="text-muted-foreground">{t("auth.invite.newIntro")}</p>
            <FormError error={newErrors.root} />
            <TextField
              id="invite-name"
              label={t("auth.field.name")}
              error={newErrors.name}
              autoComplete="name"
              {...invite.newForm.register("name")}
            />
            <PasswordField
              id="invite-new-password"
              label={t("auth.field.password")}
              hint={t("auth.field.passwordHint")}
              error={newErrors.password}
              autoComplete="new-password"
              dir="ltr"
              {...invite.newForm.register("password")}
            />
            <PasswordField
              id="invite-confirm"
              label={t("auth.field.confirmPassword")}
              error={newErrors.confirm}
              autoComplete="new-password"
              dir="ltr"
              {...invite.newForm.register("confirm")}
            />
            <Button type="submit" className="w-full" loading={invite.pending}>
              {joinLabel}
            </Button>
          </form>
        )}
      </div>
    </AuthPage>
  );
}
