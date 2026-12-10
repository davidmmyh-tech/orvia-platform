import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "./env";

/** Typed, validated config. The only way code reads env vars. */
@Injectable()
export class AppConfig {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get<Key extends keyof Env>(key: Key): Env[Key] {
    return this.config.get(key, { infer: true });
  }

  get isLocal(): boolean {
    return this.get("APP_ENV") === "local";
  }
}
