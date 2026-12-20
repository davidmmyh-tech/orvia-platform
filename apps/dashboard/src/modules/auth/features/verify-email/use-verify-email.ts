import { forgetMe } from "@/lib/session";
import { type Verified, verifyEmail } from "../../shared/auth.service";
import { useLinkAction } from "../../shared/use-link-action";

/** Opening the link signs in; the new workspace, or paying for the plan chosen first, opens next. No markup. */
export function useVerifyEmail(onVerified: (verified: Verified) => void) {
  return useLinkAction(verifyEmail, (verified) => {
    forgetMe();
    onVerified(verified);
  });
}
