import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiProperty, ApiTags } from "@nestjs/swagger";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Public } from "@/common/security/public";
import { CUSTOMER_FLAG_KEYS, type CustomerFlagKey, FeatureFlags } from "@/modules/core/flags/flags.module";

const flag = (description: string) => ApiProperty({ description, example: true });

/** Each customer-facing flag: on or off. */
export class FlagStatesDto implements Record<CustomerFlagKey, boolean> {
  @flag("Sign-up is open. Off: the sign-up page says it is closed.")
  customer_signup: boolean;

  @flag("People can be invited. Off: invite buttons are disabled.")
  customer_invites: boolean;

  @flag("Lost owner recovery requests are taken. Off: the request page says it is closed.")
  account_recovery: boolean;

  @flag("Plans can be started. Off: choosing a plan is disabled.")
  customer_subscriptions: boolean;

  @flag("Add-ons can be bought. Off: Buy more is disabled.")
  add_ons: boolean;

  @flag("A workspace's website can be paid for and switched on. Off: the website line is hidden.")
  sites: boolean;

  @flag("Chat replies. Off: conversations stay readable; writing is disabled.")
  ai_chat: boolean;

  @flag("Outputs can be rated and reported. Off: the rating buttons are hidden.")
  ai_feedback: boolean;

  @flag("Preparing a workspace: its brief. Off: the preparation screen is hidden.")
  workspace_brief: boolean;

  @flag("A workspace's files can be added and deleted. Off: the upload and delete controls are hidden; files stay visible.")
  brand_assets: boolean;

  @flag("The team can make designs and 3D models. Off: nothing new is made; files already made stay.")
  ai_media: boolean;

  @flag("The team can make videos. Off: no video is made; videos already made stay and play.")
  ai_video: boolean;

  @flag("Posts are published to the workspace's social channels. Off: the channels page says it is closed; nothing is sent.")
  social_publishing: boolean;

  @flag("Stores take online payments on their own gateway. Off: the payments page says it is closed; checkout offers cash only.")
  store_payments: boolean;

  @flag("Stores have custom pages. Off: the pages screen says it is closed and no store shows one.")
  site_pages: boolean;

  @flag("A store's own domain can be connected. Off: connecting is closed; domains already live stay.")
  own_domains: boolean;

  @flag("Shoppers can write to a store, and its workspace reads the messages. Off: the contact form takes nothing and the Messages page is hidden.")
  store_messages: boolean;

  @flag("Users can ask Orvistra for help from the dashboard. Off: the Help button is hidden.")
  support_chat: boolean;

  @flag("Stores can ask Orvistra's team for a design of their own. Off: no new request can be sent; those sent go on.")
  custom_designs: boolean;

  @flag("The team's roles can be given work. Off: the team page is hidden.")
  agents: boolean;
}

/** Public: the sign-up page reads it before anyone signs in. Flags hold no secrets. */
@ApiTags("flags")
@Public()
@Controller("flags")
export class FlagStatesController {
  constructor(private readonly flags: FeatureFlags) {}

  @Get()
  @ApiOperation({
    operationId: "flags_get",
    summary: "Which features are on",
    description: "The customer-facing feature flags, so the apps hide or disable what is off. A few seconds behind a switch (the flags cache); the API refuses on its own either way.",
  })
  @ApiDataResponse(FlagStatesDto)
  async get(): Promise<FlagStatesDto> {
    const states = await Promise.all(CUSTOMER_FLAG_KEYS.map(async (key) => [key, await this.flags.isEnabled(key)] as const));
    return Object.fromEntries(states) as unknown as FlagStatesDto;
  }
}
