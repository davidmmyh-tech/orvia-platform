-- Limits are always enforced (trial-and-limits.md): the plan_limits flag is gone.
DELETE FROM "feature_flags" WHERE "key" = 'plan_limits';
