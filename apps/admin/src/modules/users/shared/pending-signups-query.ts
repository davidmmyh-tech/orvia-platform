import { queryOptions } from "@tanstack/react-query";
import { listPendingSignups } from "./users.service";

/** Pending sign-ups for one exact email. */
export const pendingSignupsQuery = (email: string) =>
  queryOptions({ queryKey: ["pending-signups", email], queryFn: ({ signal }) => listPendingSignups(email, signal), enabled: email.length > 0 });
