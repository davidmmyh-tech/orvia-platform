/**
 * The users module's reads with their cache keys: accounts, one account, recovery requests and
 * suppressions.
 */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import {
  getCustomerAccount,
  getCustomerOverview,
  getRecoveryRequest,
  getSuppression,
  listCustomerAccounts,
  listRecoveryRequests,
  type RecoveryStatus,
} from "./users.service";

export const customerOverviewQuery = queryOptions({ queryKey: ["customer-overview"], queryFn: ({ signal }) => getCustomerOverview(signal) });

/** Accounts, newest first, 25 a page. */
export const customerAccountsQuery = (q: string) =>
  infiniteQueryOptions({
    queryKey: ["customer-accounts", q],
    queryFn: ({ pageParam, signal }) => listCustomerAccounts(q, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const customerAccountQuery = (accountId: string) =>
  queryOptions({ queryKey: ["customer-account", accountId], queryFn: ({ signal }) => getCustomerAccount(accountId, signal) });

/** Requests, oldest first; no status: those waiting for staff. */
export const recoveryRequestsQuery = (status: RecoveryStatus | undefined) =>
  infiniteQueryOptions({
    queryKey: ["recovery-requests", status ?? "open"],
    queryFn: ({ pageParam, signal }) => listRecoveryRequests(status, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const recoveryRequestQuery = (requestId: string) =>
  queryOptions({ queryKey: ["recovery-request", requestId], queryFn: ({ signal }) => getRecoveryRequest(requestId, signal) });

export const suppressionQuery = (email: string) =>
  queryOptions({ queryKey: ["email-suppression", email], queryFn: ({ signal }) => getSuppression(email, signal), enabled: email.length > 0 });

/** After a change to an account: its page, the list and the numbers. */
export const refreshAccount = (accountId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ["customer-account", accountId] }),
    queryClient.invalidateQueries({ queryKey: ["customer-accounts"] }),
    queryClient.invalidateQueries({ queryKey: ["customer-overview"] }),
  ]);

/** After an account is deleted: its page is dropped (asking again would answer "not found"), the list and the numbers are read again. */
export const forgetAccount = (accountId: string) => {
  queryClient.removeQueries({ queryKey: ["customer-account", accountId] });
  return Promise.all([queryClient.invalidateQueries({ queryKey: ["customer-accounts"] }), queryClient.invalidateQueries({ queryKey: ["customer-overview"] })]);
};

/** After a change to a recovery request: it, the queue, and its account. */
export const refreshRecovery = (requestId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ["recovery-request", requestId] }),
    queryClient.invalidateQueries({ queryKey: ["recovery-requests"] }),
    queryClient.invalidateQueries({ queryKey: ["customer-account"] }),
    queryClient.invalidateQueries({ queryKey: ["customer-overview"] }),
  ]);
