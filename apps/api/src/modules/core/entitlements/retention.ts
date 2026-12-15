/**
 * Retention rules of trials, limits, gifts and credits (data-retention.md): most go with the account;
 * the credit ledger is kept.
 */
import { keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

export const entitlementsRules = moduleRules("entitlements", [
  withParent({ id: "entitlements.trials", model: "AccountTrial", parent: "Account", personalData: false, description: "An account's trial goes with the account." }),
  withParent({ id: "entitlements.limit_overrides", model: "AccountLimitOverride", parent: "Account", personalData: false, description: "Limits staff set for one account go with the account." }),
  withParent({ id: "entitlements.gifts", model: "AccountGift", parent: "Account", personalData: false, description: "What staff gave one account, with their reason and their words to the customer, goes with the account." }),
  withParent({ id: "entitlements.gift_views", model: "AccountGiftView", parent: "AccountGift", personalData: false, description: "That a person was shown a gift's notice goes with the gift, and with the person." }),
  withParent({ id: "entitlements.credit_balances", model: "CreditBalance", parent: "Account", personalData: false, description: "The current credit balance goes with the account." }),
  keep({
    id: "entitlements.credit_entries",
    model: "CreditEntry",
    personalData: false,
    description: "The credit ledger: every grant, purchase and spend, in amounts. It stays after the account is purged, with the account link cleared; it holds no text.",
    reason: "It is the record of what credits were sold and used, which the payments for credit packs refer to. Which law applies and for how long is still open (docs/later-decisions.md); until it is answered the record has no end date.",
    reviewBy: "2027-12-01",
  }),
  keep({
    id: "entitlements.trial_claims",
    model: "TrialClaim",
    personalData: true,
    description: "That an email address already had its free trial, as a hash of the address. It outlives the account on purpose.",
    reason: "Without it, deleting an account and signing up again with the same address would give a new free trial each time. Only a hash is stored, never the address.",
    legalBasis: "Needed to give one free trial per address; the row holds a hash, not the address.",
    reviewBy: "2027-12-01",
  }),
]);
