import type { AccountRole } from "../../../../generated/prisma/enums";

/** The caller's membership of the account a route is about, set by AccountAccessGuard. */
export type Membership = {
  memberId: string;
  accountId: string;
  role: AccountRole;
  /** On @WorkspaceAccess routes: the workspace in the path, checked. */
  workspaceId?: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express exposes its Request type only through this namespace.
  namespace Express {
    interface Request {
      membership?: Membership;
    }
  }
}
