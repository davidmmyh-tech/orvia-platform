import type { CustomerAccountDetail, CustomerAccountSummary, CustomerOverview, RecoveryRequest } from "./users.service";

/** Fake test data for the users module's tests. No real people. */

export const accountSummary: CustomerAccountSummary = {
  id: "a1",
  ownerName: "Test Owner",
  ownerEmail: "owner-1@example.test",
  workspaceNames: ["Test Business 1"],
  memberCount: 2,
  billingCountry: "EG",
  currency: "EGP",
  createdAt: "2026-01-05T09:00:00.000Z",
  deletionScheduledFor: null,
  suspended: false,
};

export const overview: CustomerOverview = {
  days: ["2026-01-04", "2026-01-05"],
  series: [
    { name: "signups_requested", values: [2, 3] },
    { name: "bounces", values: [0, 1] },
  ],
  accounts: 12,
  members: 30,
  deletionsScheduled: 1,
  suspended: 0,
  recoveryWaiting: 2,
  recoveryOldestAt: "2026-01-04T09:00:00.000Z",
  purgeLastRunAt: null,
};

export const accountDetail: CustomerAccountDetail = {
  id: "a1",
  billingCountry: "EG",
  currency: "EGP",
  createdAt: "2026-01-05T09:00:00.000Z",
  activatedAt: "2026-01-05T09:10:00.000Z",
  members: [
    { userId: "u1", name: "Test Owner", email: "owner-1@example.test", role: "owner", joinedAt: "2026-01-05T09:00:00.000Z", lastSignInAt: null, emailSuppressed: true },
    { userId: "u2", name: "Test Member", email: "member-1@example.test", role: "member", joinedAt: "2026-01-06T09:00:00.000Z", lastSignInAt: null, emailSuppressed: false },
  ],
  workspaces: [{ id: "w1", name: "Test Business 1", createdAt: "2026-01-05T09:00:00.000Z" }],
  openInvites: [],
  deletions: [],
  suspensions: [],
  recentActivity: [],
};

export const suspendedAccount: CustomerAccountDetail = {
  ...accountDetail,
  suspensions: [{ reason: "payment_issue", message: "Contact support.", suspendedAt: "2026-01-07T09:00:00.000Z", suspendedBy: "Test Admin", liftedAt: null, liftedBy: null }],
};

export const recoveryRequest: RecoveryRequest = {
  id: "r1",
  status: "waiting",
  name: "Test Owner",
  newEmail: "new-owner@example.test",
  oldEmail: null,
  requestedAt: "2026-01-07T09:00:00.000Z",
  confirmedAt: "2026-01-07T09:05:00.000Z",
  accountId: null,
  approvableAt: null,
  locale: "en",
  answers: [
    { question: "businessName", answer: "Test Business 1" },
    { question: "lastInvoice", answer: null },
  ],
  linkedAt: null,
  linkedBy: null,
  linkedAutomatically: false,
  decidedAt: null,
  decidedBy: null,
  rejection: null,
  staffNote: null,
  linkedThisWeek: 0,
  account: null,
};
