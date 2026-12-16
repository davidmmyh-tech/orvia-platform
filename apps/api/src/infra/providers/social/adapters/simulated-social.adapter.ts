import { createHash, randomUUID } from "node:crypto";
import { callProvider, type ProviderLog } from "../../call-provider";
import { ProviderErrorCode, ProviderRejected, ProviderUnavailable } from "../../provider-error";
import { simulatedWait } from "../../simulations";
import {
  SOCIAL_CHANNELS,
  type SocialAccount,
  type SocialAccountOptions,
  type SocialChannel,
  type SocialConnection,
  SocialErrorCode,
  SocialOperation,
  type SocialOption,
  type SocialPost,
  type SocialPostRequest,
  type SocialProvider,
  type SocialWebhookEvent,
  type SocialWebhookRequest,
} from "../social.port";
import { parseSocialWebhookBody, signStandardWebhook, verifyStandardWebhook } from "./standard-webhook";

/** What the simulator's own webhooks say. */
export type SimulatedSocialWebhookBody = { type: "post"; postRef: string } | { type: "account_disconnected"; accountRef: string } | { type: "other" };

/**
 * Words in a post's text that make the simulator answer a certain way, so every outcome can be
 * seen locally and tested. A text with none is published.
 */
export const SIMULATED_SOCIAL_MARKERS = {
  /** The provider is down. */
  down: "[sim:down]",
  /** The same content already went out. */
  duplicate: "[sim:duplicate]",
  /** The account must be connected again. */
  reconnect: "[sim:reconnect]",
  /** The channel refuses the content. */
  refuse: "[sim:refuse]",
  /** Still publishing when the call answers; published when read later. */
  slow: "[sim:slow]",
} as const;

/** The places the simulated sign-in of each channel can connect. None: the account connects at once. */
const CHOICES: Record<SocialChannel, SocialOption[]> = {
  instagram: [],
  tiktok: [],
  facebook: [
    { id: "page-1", name: "Simulated Page One", kind: "page" },
    { id: "page-2", name: "Simulated Page Two", kind: "page" },
  ],
  linkedin: [
    { id: "member", name: "Simulated Member", kind: "profile" },
    { id: "company", name: "Simulated Company", kind: "organization" },
  ],
};

const TIKTOK_AUDIENCES = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"];
const NEEDS_PICTURE: readonly SocialChannel[] = ["instagram", "tiktok"];

const isChannel = (value: string | undefined): value is SocialChannel => (SOCIAL_CHANNELS as readonly string[]).includes(value ?? "");
const notFound = () => new ProviderRejected(SocialErrorCode.notFound);

type Outcome = "ok" | "slow" | "refused";

/**
 * Pretend social provider for local work and tests: connects nothing and posts nowhere. It keeps
 * no state: every ref says what it stands for, so the API and the worker, two programs, agree
 * without sharing memory. The simulated sign-in sends the person straight back, already signed in.
 * `published` lists what this process was asked to post, for tests.
 */
export class SimulatedSocialProvider implements SocialProvider {
  readonly name = "simulated";
  readonly published: Array<SocialPostRequest & { ref: string }> = [];

  constructor(private readonly options: { log: ProviderLog; webhookSecret?: string; callDelayMs?: number; now?: () => number; nextId?: () => string }) {}

  group(key: string): Promise<{ groupRef: string }> {
    return this.call(SocialOperation.group, () => ({ groupRef: `sim_grp_${key}` }));
  }

  connect(request: { groupRef: string; channel: SocialChannel; returnUrl: string }): Promise<SocialConnection> {
    return this.call(SocialOperation.connect, () => {
      const ref = `sim_con_${request.channel}_${(this.options.nextId ?? randomUUID)().replaceAll("_", "-")}`;
      // The simulated sign-in: straight back to us, as a provider returns the person, with the connection named.
      const back = new URL(request.returnUrl);
      back.searchParams.set("connectionId", ref);
      return { ref, state: "awaiting_sign_in" as const, signInUrl: back.toString(), options: [], accountRef: null };
    });
  }

  connection(connectionRef: string): Promise<SocialConnection> {
    return this.call(SocialOperation.connection, () => {
      const { channel, id } = connectionOf(connectionRef);
      const options = CHOICES[channel];
      if (options.length > 0) return { ref: connectionRef, state: "awaiting_choice" as const, signInUrl: null, options, accountRef: null };
      return { ref: connectionRef, state: "connected" as const, signInUrl: null, options: [], accountRef: `sim_acc_${channel}_${id}_only` };
    });
  }

  choose(connectionRef: string, optionId: string): Promise<SocialConnection> {
    return this.call(SocialOperation.choose, () => {
      const { channel, id } = connectionOf(connectionRef);
      if (!CHOICES[channel].some((option) => option.id === optionId)) throw new ProviderRejected(ProviderErrorCode.invalidRequest);
      return { ref: connectionRef, state: "connected" as const, signInUrl: null, options: [], accountRef: `sim_acc_${channel}_${id}_${optionId}` };
    });
  }

  account(accountRef: string): Promise<SocialAccount> {
    return this.call(SocialOperation.account, () => {
      const { channel, optionId } = accountOf(accountRef);
      const option = CHOICES[channel].find((entry) => entry.id === optionId);
      return { ref: accountRef, channel, handle: `simulated_${channel}`, name: option?.name ?? "Simulated account", state: "connected" as const };
    });
  }

  disconnect(): Promise<void> {
    return this.call(SocialOperation.disconnect, () => undefined);
  }

  accountOptions(accountRef: string, channel: SocialChannel): Promise<SocialAccountOptions> {
    return this.call(SocialOperation.options, () => {
      accountOf(accountRef);
      return { audiences: channel === "tiktok" ? [...TIKTOK_AUDIENCES] : [] };
    });
  }

  publish(request: SocialPostRequest): Promise<SocialPost> {
    return this.call(SocialOperation.publish, () => {
      accountOf(request.accountRef);
      const has = (marker: string) => request.text.includes(marker);
      if (has(SIMULATED_SOCIAL_MARKERS.down)) throw new ProviderUnavailable(`${ProviderErrorCode.statusPrefix}503`);
      if (has(SIMULATED_SOCIAL_MARKERS.duplicate)) throw new ProviderRejected(SocialErrorCode.duplicate);
      if (has(SIMULATED_SOCIAL_MARKERS.reconnect)) throw new ProviderRejected(SocialErrorCode.reconnectNeeded);
      if (!request.picture && NEEDS_PICTURE.includes(request.channel)) throw new ProviderRejected(ProviderErrorCode.invalidRequest);

      const outcome: Outcome = has(SIMULATED_SOCIAL_MARKERS.refuse) ? "refused" : has(SIMULATED_SOCIAL_MARKERS.slow) ? "slow" : "ok";
      const key = createHash("sha256").update(request.idempotencyKey).digest("hex").slice(0, 16);
      const ref = `sim_post_${outcome}_${request.channel}_${key}_${Buffer.from(request.reference).toString("hex")}`;
      if (!this.published.some((sent) => sent.ref === ref)) this.published.push({ ...request, ref });
      const post = postOf(ref);
      return outcome === "slow" ? { ...post, state: "publishing" as const, url: null } : post;
    });
  }

  post(postRef: string): Promise<SocialPost> {
    return this.call(SocialOperation.post, () => postOf(postRef));
  }

  readWebhook(request: SocialWebhookRequest): SocialWebhookEvent {
    const eventId = verifyStandardWebhook(request, this.options.webhookSecret, (this.options.now ?? Date.now)());
    const body = parseSocialWebhookBody(request.rawBody) as Partial<{ type: string; postRef: string; accountRef: string }>;
    if (body.type === "post" && typeof body.postRef === "string") return { kind: "post", eventId, postRef: body.postRef, post: postOf(body.postRef) };
    if (body.type === "account_disconnected" && typeof body.accountRef === "string") return { kind: "account_disconnected", eventId, accountRef: body.accountRef };
    return { kind: "ignored", eventId };
  }

  /** A signed webhook as this simulator would send it: for tests and for trying the flow locally. */
  webhook(body: SimulatedSocialWebhookBody, id: string = randomUUID()): SocialWebhookRequest {
    if (!this.options.webhookSecret) throw new Error("The simulated social provider needs a webhook secret to sign with.");
    return signStandardWebhook(JSON.stringify(body), this.options.webhookSecret, id, (this.options.now ?? Date.now)());
  }

  private call<T>(operation: string, run: () => T): Promise<T> {
    return callProvider({ provider: this.name, operation, log: this.options.log, policy: { attempts: 1 } }, async () => {
      await simulatedWait(this.options.callDelayMs);
      return run();
    });
  }
}

function connectionOf(ref: string): { channel: SocialChannel; id: string } {
  const [sim, kind, channel, id] = ref.split("_");
  if (sim !== "sim" || kind !== "con" || !isChannel(channel) || !id) throw notFound();
  return { channel, id };
}

function accountOf(ref: string): { channel: SocialChannel; optionId: string } {
  const [sim, kind, channel, id, optionId] = ref.split("_");
  if (sim !== "sim" || kind !== "acc" || !isChannel(channel) || !id || !optionId) throw notFound();
  return { channel, optionId };
}

/** A post as it stands once the channel has answered: what its ref says. */
function postOf(ref: string): SocialPost {
  const [sim, kind, outcome, channel, key, reference] = ref.split("_");
  if (sim !== "sim" || kind !== "post" || !isChannel(channel) || !key || !reference || !["ok", "slow", "refused"].includes(outcome ?? "")) throw notFound();
  const ours = Buffer.from(reference, "hex").toString("utf8");
  if (outcome === "refused") return { ref, state: "failed", url: null, failure: "content_refused", reference: ours };
  return { ref, state: "published", url: `https://social.example.test/${channel}/${key}`, failure: null, reference: ours };
}
