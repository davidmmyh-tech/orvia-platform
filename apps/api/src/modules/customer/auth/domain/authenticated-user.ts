import type { Locale } from "../../../../generated/prisma/enums";

/** The signed-in customer, set on the request by CustomerAuthGuard. */
export type AuthenticatedUser = {
  id: string;
  email: string;
  name: string;
  locale: Locale;
  /** The session's id (a hash of its token) and when the password was last typed in it. */
  session: { id: string; confirmedAt: Date };
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express exposes its Request type only through this namespace.
  namespace Express {
    interface Request {
      customer?: AuthenticatedUser;
    }
  }
}
