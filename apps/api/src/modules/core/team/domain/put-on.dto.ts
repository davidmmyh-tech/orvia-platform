/** What can be put on a picture or a video in a workspace now, and what was left off a draft (docs/features/ai-media.md, What goes on). */
import { POST_DESIGNS, type PostDesign } from "@/modules/core/files/files.module";
import { ApiProperty } from "@nestjs/swagger";
import { END_CARD_SECONDS, ON_ITEMS, ON_LANGUAGES, ON_PLACES, ON_TEXT_MAX, ON_WHYS, type OnItem, type OnLanguage, type OnPlace, type OnWhy } from "./put-on-rules";

export class OnTextDto {
  @ApiProperty({ description: "In English. Empty when the store has none.", example: "Winter gift set" })
  en: string;

  @ApiProperty({ description: "In Arabic. Empty when the store has none.", example: "طقم هدايا الشتا" })
  ar: string;
}

export class OnPriceDto {
  @ApiProperty({ type: OnTextDto, description: "What it sells at now, as the store's page writes it (`formatMoney`).", example: { en: "EGP 960", ar: "٩٦٠ ج.م." } })
  now: OnTextDto;

  @ApiProperty({ type: OnTextDto, nullable: true, description: "The price crossed out beside it, where the store's own rule shows one (a sale price, or a discount that applies by itself). Null: none." })
  was: OnTextDto | null;

  @ApiProperty({ description: "Its variants do not all cost the same: this is the lowest, and it is drawn after the word \"From\"." })
  from: boolean;
}

export class OnProductDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: OnTextDto, description: "Its name in the catalog. Drawn in the language asked for, or in the other when it has none in that one." })
  name: OnTextDto;

  @ApiProperty({ type: OnPriceDto, nullable: true, description: "Null: it has no price yet, so a price chosen for it is left off (`no_price`)." })
  price: OnPriceDto | null;
}

export class OnDiscountDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ type: OnTextDto, description: "The offer exactly as it is drawn: worded by the API from the discount's own facts (what it takes off, its smallest order, its code). Not a text to translate.", example: { en: "20% off with code WINTER", ar: "خصم ٢٠٪ بكود WINTER" } })
  offer: OnTextDto;

  @ApiProperty({ enum: ["active", "scheduled"], description: "`scheduled`: it has not started yet. One that is over is not listed, and is left off a piece that names it (`discount_over`)." })
  state: "active" | "scheduled";
}

export class PutOnOptionsDto {
  @ApiProperty({ enum: ON_ITEMS, enumName: "OnItem", isArray: true, description: "Every item there is, in the order it is drawn." })
  items: OnItem[];

  @ApiProperty({ enum: ON_PLACES, enumName: "OnPlace", isArray: true, description: "Where it sits on a picture, the default first." })
  places: OnPlace[];

  @ApiProperty({ enum: POST_DESIGNS, enumName: "PostDesign", isArray: true, description: "The designs a designed post (`headline`) can be laid in." })
  designs: PostDesign[];

  @ApiProperty({ description: "The brand kit has a logo to put on. False: it is left off (`no_logo`)." })
  logo: boolean;

  @ApiProperty({ type: String, nullable: true, description: "The address that would be drawn now: the store's while it is public, else the brief's link when it is a web address. Null: none, so it is left off (`no_address`).", example: "aroma.example.com" })
  storeAddress: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The number the store takes orders on, as it would be drawn. Null: none (`no_number`).", example: "+20 100 123 4567" })
  whatsapp: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The business's phone, as it would be drawn (business-details.md). Null: none (`no_phone`).", example: "+20 100 123 4567" })
  phone: string | null;

  @ApiProperty({ type: OnTextDto, nullable: true, description: "Where the business is, in one short line (its area and governorate), in each language. Null: it has no address, or keeps it private (`no_place`).", example: { en: "Maadi, Cairo", ar: "المعادي، القاهرة" } })
  address: OnTextDto | null;

  @ApiProperty({ type: [OnProductDto], description: "The store's products a name or a price can be read from, newest first, at most 50." })
  products: OnProductDto[];

  @ApiProperty({ type: [OnDiscountDto], description: "The store's discounts an offer can be read from (running or still to start), newest first, at most 50." })
  discounts: OnDiscountDto[];

  @ApiProperty({ description: "The longest free line, in characters.", example: ON_TEXT_MAX })
  textMax: number;

  @ApiProperty({ description: "How long a video's end card is shown, in seconds: added to the video's length.", example: END_CARD_SECONDS })
  endSeconds: number;

  @ApiProperty({ enum: ON_LANGUAGES, enumName: "OnLanguage", description: "The language it is drawn in when none is chosen: the workspace's content language, Arabic unless it is English only." })
  languageDefault: OnLanguage;
}

export class LeftOffDto {
  @ApiProperty({ type: Number, nullable: true, description: "Which picture of the set, from 1. Null for a video.", example: 1 })
  picture: number | null;

  @ApiProperty({ enum: ON_ITEMS, enumName: "OnItem" })
  item: OnItem;

  @ApiProperty({ enum: ON_WHYS, enumName: "OnWhy", description: "`no_logo`: the brand kit has none. `no_address`: no public store and no web address in the brief. `no_number`: the store has no order number and the business no WhatsApp number. `no_phone`: the business has no phone. `no_place`: the business has no address, or does not show it. `product_gone`: the product named is not in the catalog. `no_price`: it has no price. `discount_gone`: the discount named is not the store's. `discount_over`: it ended or is used up. `not_drawn`: it could not be drawn, and the piece was kept without it." })
  why: OnWhy;
}
