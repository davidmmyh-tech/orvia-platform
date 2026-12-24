import { Injectable } from "@nestjs/common";
import type { z } from "zod";
import type { Membership } from "@/modules/core/accounts/accounts.module";
import type { ProposalKindInfo } from "./proposal-rules";

/** Who confirms, and where: the chat it was proposed in. */
export interface ProposalAsk {
  caller: Membership;
  userId: string;
  workspaceId: string;
  conversationId: string;
}

/** What a card says before it is confirmed. `no_social_account`: its posts have no connected channel to go out on. `pictures_without_product`: no photo of the product was sent, so its pictures will not show it. */
export const PROPOSAL_NOTES = ["no_social_account", "pictures_without_product"] as const;
export type ProposalNote = (typeof PROPOSAL_NOTES)[number];

/** What confirming made, for the way there: the kind of thing, and its id when it has one. */
export interface ProposalResult {
  target: "campaign" | "product_drafts" | "product_work" | "site_fill" | "page";
  id: string | null;
}

/**
 * One kind of work the Team lead can propose (docs/features/ai-and-chat.md, Proposals). Registered
 * by the module that does the work: its schema says what a proposal holds, and confirming goes
 * through that module's own services, so every rule, gate and charge stays theirs. The AI module
 * knows no other module's work.
 */
export interface ProposalKind<T = unknown> extends ProposalKindInfo {
  schema: z.ZodType<T>;
  /**
   * For a kind whose proposal names pictures. What the Team lead wrote is held to the pictures the
   * person sent in this chat (`sent`, their file ids): the proposal with only those, or null when
   * it cannot stand without the rest. So a picture is never made up, and never another chat's.
   */
  keepPictures?(payload: T, sent: ReadonlySet<string>): T | null;
  /**
   * A chat holds one of it at a time: proposed again (the person asked for a change), the one
   * still open before it is put aside, so the chat never shows two plans to choose between.
   */
  replaces?: boolean;
  /**
   * What the person should know before confirming, as keys the apps word (`ProposalNote`): what
   * confirming will not do by itself. Asked for an open proposal each time it is shown.
   */
  notes?(workspaceId: string, payload: T): Promise<ProposalNote[]>;
  /** Only the account's owner and admins confirm it (the same rule as the page it is asked from). */
  managersOnly?: boolean;
  /** Whether it can be proposed now (its flags are on). Off, the model is not told of it. */
  offered(): Promise<boolean>;
  /** Does the work. Throws the service's own refusals (`AppException`), which the card shows. */
  confirm(ask: ProposalAsk, payload: T): Promise<ProposalResult>;
}

/** Every kind of work that can be proposed, by its kind. */
@Injectable()
export class ProposalKinds {
  private readonly kinds = new Map<string, ProposalKind>();

  register<T>(kind: ProposalKind<T>): void {
    this.kinds.set(kind.kind, kind as ProposalKind);
  }

  of(kind: string): ProposalKind | null {
    return this.kinds.get(kind) ?? null;
  }

  /** The kinds that can be proposed now, in the order they were registered. */
  async offered(): Promise<ProposalKind[]> {
    const all = [...this.kinds.values()];
    const open = await Promise.all(all.map((kind) => kind.offered()));
    return all.filter((_, index) => open[index]);
  }
}
