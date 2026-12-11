import type { StaffRole } from "../../../../generated/prisma/enums";

/** The signed-in staff member, set on the request by StaffAuthGuard. */
export type AuthenticatedStaff = {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Express exposes its Request type only through this namespace.
  namespace Express {
    interface Request {
      staff?: AuthenticatedStaff;
    }
  }
}
