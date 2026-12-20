-- Whether the trial includes the marketing team (plans/12-package-kinds.md): the setting, and each account's copy. Every trial so far did.
ALTER TABLE "trial_settings" ADD COLUMN "includes_marketing" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "account_trials" ADD COLUMN "includes_marketing" BOOLEAN NOT NULL DEFAULT true;
