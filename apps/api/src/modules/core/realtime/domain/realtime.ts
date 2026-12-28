import { Injectable } from "@nestjs/common";
import { RealtimeEvent, roomOf } from "./realtime.events";
import { RealtimeGateway } from "./realtime.gateway";

/**
 * Tells who is listening that something is new (docs/features/realtime.md). Through the Redis
 * adapter it reaches the sockets of every copy of the API. Where no socket server runs (the
 * worker, a script) it says nothing: every screen reads again when its connection comes back.
 */
@Injectable()
export class Realtime {
  constructor(private readonly gateway: RealtimeGateway) {}

  inboxChanged(workspaceId: string): void {
    this.gateway.server?.to(roomOf.workspace(workspaceId)).emit(RealtimeEvent.inboxChanged, { workspaceId });
  }

  /** To the conversation's user, in every tab, and to staff in the support inbox. */
  supportChanged(userId: string, conversationId: string): void {
    this.gateway.server?.to([roomOf.user(userId), roomOf.supportStaff()]).emit(RealtimeEvent.supportChanged, { conversationId });
  }

  /** To staff only: a conversation was taken, given or noted, which its user need not hear about. */
  supportStaffChanged(conversationId: string): void {
    this.gateway.server?.to(roomOf.supportStaff()).emit(RealtimeEvent.supportChanged, { conversationId });
  }

  /** Whether the user has a page of the dashboard open now, on any copy of the API. False where no socket server runs. */
  async isOnline(userId: string): Promise<boolean> {
    const server = this.gateway.server;
    if (!server) return false;
    return (await server.in(roomOf.user(userId)).fetchSockets()).length > 0;
  }

  /** To everyone of the workspace with the dashboard open: the Team chat is shared, so what one person does in it the others see. */
  teamChatChanged(workspaceId: string, conversationId: string): void {
    this.gateway.server?.to(roomOf.workspace(workspaceId)).emit(RealtimeEvent.teamChatChanged, { workspaceId, conversationId });
  }

  /** To the shopper's browser in that chat. */
  chatChanged(chatId: string): void {
    this.gateway.server?.to(roomOf.chat(chatId)).emit(RealtimeEvent.chatChanged, { chatId });
  }
}
