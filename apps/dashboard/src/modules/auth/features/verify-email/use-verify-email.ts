import { forgetMe } from "@/lib/session";
import { verifyEmail } from "../../shared/auth.service";
import { useLinkAction } from "../../shared/use-link-action";

/** Opening the link signs in; the new workspace opens next. No markup. */
export function useVerifyEmail(onVerified: (workspaceId: string) => void) {
  return useLinkAction(verifyEmail, (workspaceId) => {
    forgetMe();
    onVerified(workspaceId);
  });
}
