/** What the API says about a store: to the sites app, the two facts the request path needs; to the dashboard, its facts, its state and whether it may be published. */
import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsString, Length, MaxLength } from "class-validator";
import { PUBLISH_REFUSALS, type PublishRefusal, STORE_STATES, type StoreState } from "./store-state-rules";

/** The languages a store's pages can exist in. */
export const STORE_LANGUAGES = ["en", "ar"] as const;
export type StoreLanguage = (typeof STORE_LANGUAGES)[number];

export const SLUG_CHECK_PROBLEMS = ["invalid", "too_short", "too_long", "reserved", "taken"] as const;
export type SlugCheckProblem = (typeof SLUG_CHECK_PROBLEMS)[number];

export class StoreRefDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ description: "The first label of the store's host on the stores domain.", example: "test-store-1" })
  slug!: string;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", description: "The language a visitor gets first: the platform's own text on the store's pages is in it." })
  language!: StoreLanguage;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", isArray: true, description: "Every language its pages exist in. `language` is at the root of its address; another is under its code (`/ar`, `/en`)." })
  languages!: StoreLanguage[];

  @ApiProperty({ type: String, nullable: true, description: "The store's own hostname while its visitors are sent there; null: its host on the stores domain. What its pages call their address.", example: "www.example.com" })
  host!: string | null;
}

export const STORE_LOOKUP_KINDS = ["store", "unavailable", "moved"] as const;
export type StoreLookupKind = (typeof STORE_LOOKUP_KINDS)[number];

export class StoreLookupDto {
  @ApiProperty({ enum: STORE_LOOKUP_KINDS, enumName: "StoreLookupKind", description: "`store`: public now. `unavailable`: published, and not to be shown now (its workspace lost its website or is locked, or every store is switched off). `moved`: the address was given up by a store that is public at `movedTo`." })
  kind!: StoreLookupKind;

  @ApiProperty({ type: String, format: "uuid", nullable: true, description: "The store, for `store` and `unavailable`." })
  id!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The store's slug, for `store`: where its pages are inside the sites app, whichever host was asked for." })
  slug!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The slug to send the visitor to, for `moved`." })
  movedTo!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The store's own hostname while its visitors are sent there, for `store` and `moved`. Asked for at any other host, the visitor is sent to it; null: to the store's host on the stores domain.", example: "www.example.com" })
  host!: string | null;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", nullable: true, description: "The store's default language, for `store`." })
  language!: StoreLanguage | null;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", isArray: true, description: "Every language the store's pages exist in, for `store`; empty otherwise." })
  languages!: StoreLanguage[];
}

export class StorePublishDto {
  @ApiProperty({ description: "Nothing stands between this store and being public." })
  allowed!: boolean;

  @ApiProperty({ enum: PUBLISH_REFUSALS, enumName: "PublishRefusal", nullable: true, description: "The first thing in the way, or null." })
  refusal!: PublishRefusal | null;
}

export class StoreWebsiteDto {
  @ApiProperty({ description: "The owner switched this workspace's website on: it uses one of the account's website places." })
  on!: boolean;

  @ApiProperty({ description: "Staff gave this workspace a website; it uses no place." })
  given!: boolean;
}

export class StoreSuggestionDto {
  @ApiProperty({ type: String, nullable: true, description: "A slug made from the workspace's name, when one can be made and is free." })
  slug!: string | null;
}

export class StoreDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ description: "Its address and languages have been saved once." })
  setUp!: boolean;

  @ApiProperty({ type: String, nullable: true })
  slug!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "`<slug>.<stores domain>`; null until set up, or when the API is not told the stores domain.", example: "test-store-1.stores.example.com" })
  host!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The store's own hostname while its visitors are sent there (own-domains.md); null: it is at `host`.", example: "www.example.com" })
  ownHost!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The store's public address, to link to, at its own domain when it is there; null until set up, or when the API is not told the stores domain and the preview's address.", example: "https://test-store-1.stores.example.com" })
  url!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "What every store's host ends with, to show beside the address while it is typed; null when the API is not told it.", example: "stores.example.com" })
  domain!: string | null;

  @ApiProperty({ description: "How many days an address the store gives up stays held for its account.", example: 90 })
  slugHoldDays!: number;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", isArray: true })
  languages!: StoreLanguage[];

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", nullable: true })
  defaultLanguage!: StoreLanguage | null;

  @ApiProperty({ enum: STORE_STATES, enumName: "StoreState", description: "Computed from the store, its workspace and the plan; never stored." })
  state!: StoreState;

  @ApiProperty({ type: StorePublishDto })
  publish!: StorePublishDto;

  @ApiProperty({ type: StoreWebsiteDto })
  website!: StoreWebsiteDto;

  @ApiProperty({ type: StoreSuggestionDto, nullable: true, description: "What to offer in the set-up form; null once set up." })
  suggested!: StoreSuggestionDto | null;

  @ApiProperty({ description: "The caller may change the store's facts: the account's owner and admins." })
  canEdit!: boolean;
}

export class SaveStoreDto {
  @ApiProperty({ description: "Lowercase letters, digits and single hyphens between them; 3 to 40 characters; not a reserved name.", example: "test-store-1" })
  @IsString()
  @MaxLength(63)
  slug!: string;

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", isArray: true, description: "One or both." })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STORE_LANGUAGES.length)
  @ArrayUnique()
  @IsIn(STORE_LANGUAGES, { each: true })
  languages!: StoreLanguage[];

  @ApiProperty({ enum: STORE_LANGUAGES, enumName: "StoreLanguage", description: "One of `languages`." })
  @IsIn(STORE_LANGUAGES)
  defaultLanguage!: StoreLanguage;
}

export class PreviewLinkDto {
  @ApiProperty({ description: "The store's preview: whoever has this address can look at the draft, and can do nothing through it. It has no time limit; resetting it replaces it.", example: "https://preview.stores.example.com/3q2-7wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" })
  url!: string;
}

export class SlugCheckDto {
  @ApiProperty()
  slug!: string;

  @ApiProperty()
  available!: boolean;

  @ApiProperty({ enum: SLUG_CHECK_PROBLEMS, enumName: "SlugCheckProblem", nullable: true })
  problem!: SlugCheckProblem | null;
}

export class WorkspaceWebsiteRowDto {
  @ApiProperty({ format: "uuid" })
  workspaceId!: string;

  @ApiProperty()
  workspaceName!: string;

  @ApiProperty()
  locked!: boolean;

  @ApiProperty({ type: StoreWebsiteDto })
  website!: StoreWebsiteDto;

  @ApiProperty({ description: "The workspace's store may be public." })
  has!: boolean;

  @ApiProperty({ type: String, nullable: true, description: "Null until the store is set up." })
  slug!: string | null;

  @ApiProperty({ enum: STORE_STATES, enumName: "StoreState" })
  state!: StoreState;
}

export class AccountWebsitesDto {
  @ApiProperty({ type: [WorkspaceWebsiteRowDto], description: "Every workspace of the account, oldest first." })
  workspaces!: WorkspaceWebsiteRowDto[];
}

export class GiveWebsiteDto {
  @ApiProperty({ description: "True gives the workspace a website; false takes a given one back." })
  @IsBoolean()
  given!: boolean;

  @ApiProperty({ description: "Why, for the audit record.", minLength: 3, maxLength: 500 })
  @IsString()
  @Length(3, 500)
  reason!: string;
}
