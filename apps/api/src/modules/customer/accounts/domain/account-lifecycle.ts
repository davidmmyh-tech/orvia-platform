import { Injectable } from "@nestjs/common";

export type AccountListener = (accountId: string) => Promise<void>;

/**
 * Lets other modules act when something happens to an account, without the accounts module
 * knowing them (billing imports accounts, so accounts cannot import billing). Listeners register
 * at start-up; each runs in turn, and a failing one fails the action that called it.
 */
@Injectable()
export class AccountLifecycle {
  private readonly deletionListeners: AccountListener[] = [];

  /** Runs after an account's deletion is scheduled, when nobody can work in it any more. */
  onDeletionScheduled(listener: AccountListener): void {
    this.deletionListeners.push(listener);
  }

  async deletionScheduled(accountId: string): Promise<void> {
    for (const listener of this.deletionListeners) await listener(accountId);
  }
}
