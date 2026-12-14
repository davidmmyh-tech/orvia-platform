/**
 * The account at the AI provider (docs/features/ai-and-chat.md, The gate): what is left of the
 * prepaid balance. One port, adapters chosen by config (`AI_ACCOUNT_PROVIDER`). Modules inject
 * AI_ACCOUNT and never import an adapter.
 */
export const AI_ACCOUNT = Symbol("AI_ACCOUNT");

/** `disabled`: no paid provider is in use, so there is no balance to watch. */
export const AI_ACCOUNT_ADAPTER_NAMES = ["runware", "simulated", "disabled"] as const;
export type AiAccountAdapterName = (typeof AI_ACCOUNT_ADAPTER_NAMES)[number];

export const AiAccountOperation = { balance: "ai.account.balance" } as const;

export interface AiAccountBalance {
  /** Millionths of a US dollar, a whole number. Zero or less: the provider refuses paid calls. */
  balanceMicroUsd: number;
}

export interface AiAccountProvider {
  readonly name: Exclude<AiAccountAdapterName, "disabled">;
  /** Throws ProviderRejected (bad key) or ProviderUnavailable (down, or an answer with no balance). */
  balance(): Promise<AiAccountBalance>;
}

/** Null when `AI_ACCOUNT_PROVIDER=disabled`. */
export type AiAccountSlot = AiAccountProvider | null;
