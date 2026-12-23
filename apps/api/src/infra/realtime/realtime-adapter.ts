import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import type { Redis } from "ioredis";
import type { Server, ServerOptions } from "socket.io";
import { AppConfig } from "@/config/app-config";

/** Where the live connection answers (docs/features/realtime.md): on the API's host, beside `/v1`. */
export const REALTIME_PATH = "/v1/realtime";

/**
 * The socket.io server of the live connection (docs/features/realtime.md): its path, the origins
 * the dashboard and the admin come from, and, when `redis` is given, the Redis adapter that lets
 * any copy of the API reach any socket (a process holds no state). Tests and the OpenAPI script
 * run one copy and need no Redis; `main.ts` gives it.
 */
export class RealtimeAdapter extends IoAdapter {
  private readonly origins: string[];

  constructor(
    app: INestApplicationContext,
    private readonly redis: Redis | null = null,
  ) {
    super(app);
    const config = app.get(AppConfig);
    // Unique, and empty only locally (any origin), as the API's own CORS (configure-app.ts).
    this.origins = [...new Set([...config.get("CORS_ORIGINS"), ...config.get("ADMIN_ORIGINS")])];
  }

  override createIOServer(port: number, options?: Partial<ServerOptions>): Server {
    const server = super.createIOServer(port, {
      ...options,
      path: REALTIME_PATH,
      serveClient: false,
      // Nothing rides on a cookie: a ticket in the handshake says who connects.
      cors: { origin: this.origins.length === 0 ? true : this.origins, credentials: false },
    } as ServerOptions) as Server;
    if (this.redis) server.adapter(createAdapter(this.redis.duplicate(), this.redis.duplicate()));
    return server;
  }
}
