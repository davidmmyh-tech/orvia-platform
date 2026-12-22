/**
 * Retention rules of limits, gifts and credits (data-retention.md): most go with the account;
 * the credit ledger is kept.
 */
import { keep, moduleRules, withParent } from "@/infra/retention/retention-rule";

export const entitlementsRules = moduleRules("entitlements", [
  withParent({ id: "entitlements.limit_overrides", model: "AccountLimitOverride", parent: "Account", personalData: false, description: "Limits staff set for one account go with the account." }),
  withParent({ id: "entitlements.gifts", model: "AccountGift", parent: "Account", personalData: false, description: "What staff gave one account, with their reason and their words to the customer, goes with the account." }),
  withParent({ id: "entitlements.gift_views", model: "AccountGiftView", parent: "AccountGift", personalData: false, description: "That a person was shown a gift's notice goes with the gift, and with the person." }),
  keep({ id: "entitlements.free_account_setting", model: "FreeAccountSetting", personalData: false, description: "The free account's setting: one current row.", reason: "A setting with a single current row; what each account got is in the credit ledger. There is nothing to age out.", reviewBy: "2027-12-01" }),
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
    id: "entitlements.free_credit_claims",
    model: "FreeCreditClaim",
    personalData: true,
    description: "That an email address's account already got the free AI credits, as a hash of the address. It outlives the account on purpose.",
    reason: "Without it, deleting an account and signing up again with the same address would give the free credits each time. Only a hash is stored, never the address.",
    legalBasis: "Needed to give the free credits once per address; the row holds a hash, not the address.",
    reviewBy: "2027-12-01",
  }),
]);
