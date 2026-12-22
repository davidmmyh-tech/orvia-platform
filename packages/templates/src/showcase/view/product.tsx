import type { ProductView } from "../../kit/catalog.ts";
import { BuyBox, Options, Price, Share, Specs } from "../../kit/catalog-parts.tsx";
import { ProductModel } from "../../kit/motion/product-model.tsx";
import { Paragraphs, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import type { ShownModel, ShownPicture, ViewProps } from "../../kit/view-types.ts";
import type { ShowcaseSettings } from "../schema.ts";

type Props = ViewProps<ShowcaseSettings>;
type Text = Props["text"];

/**
 * The product on its stage: its 3D model where there is one, over its picture until it loads;
 * else the picture; else its name. The ground is a soft round light in the store's colours.
 */
export function Stage({ model, poster, alt, hint, sampleNote, turn, name, eager = false }: { model: ShownModel | null; poster: ShownPicture | null; alt: string; hint: string; sampleNote: string; turn: boolean; name: string; eager?: boolean }) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-store bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--s-main)_14%,var(--s-bg)),var(--s-bg))]">
      {model ? (
        <ProductModel model={model} poster={poster} alt={alt} hint={hint} sampleNote={sampleNote} turnWithScroll={turn} className="h-full w-full" />
      ) : poster ? (
        <Picture picture={poster} alt={alt} eager={eager} sizes="(min-width: 1024px) 50vw, 100vw" />
      ) : (
        <PicturePlaceholder name={name} />
      )}
    </div>
  );
}

/** The product's pictures: the first large, the others in a row under it. Every one is a plain picture: no script needed to see them. */
export function Gallery({ product, name, text, eager = false }: { product: ProductView; name: string; text: Text; eager?: boolean }) {
  const [first, ...rest] = product.pictures;
  return (
    <div className="space-y-3">
      <div className="aspect-square w-full overflow-hidden rounded-store bg-s-soft">{first ? <Picture picture={first.picture} alt={first.alt} eager={eager} sizes="(min-width: 1024px) 50vw, 100vw" /> : <PicturePlaceholder name={product.title || name} />}</div>
      {rest.length > 0 && (
        <ul aria-label={text("product.pictures.label")} className="grid grid-cols-4 gap-3">
          {rest.slice(0, 8).map((item) => (
            <li key={item.picture.src} className="aspect-square overflow-hidden rounded-store bg-s-soft">
              <Picture picture={item.picture} alt={item.alt} sizes="(min-width: 1024px) 12vw, 25vw" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What buys the product: its name, price, choices and button, then what it says of itself. `heading`: its name's level on this page. */
export function BuyPanel({ product, text, heading }: { product: ProductView; text: Text; heading: "h1" | "h2" }) {
  const Title = heading;
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Title className="font-s-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{product.title}</Title>
        <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
      </div>
      {product.description && <Paragraphs text={product.description} className="text-s-muted" />}
      {product.options.length > 0 && <Options product={product} />}
      <BuyBox product={product} text={text} />
      {product.specs.length > 0 && (
        <section aria-labelledby="specs-title" className="space-y-3">
          <h2 id="specs-title" className="text-sm font-semibold">
            {text("product.specs")}
          </h2>
          <Specs product={product} />
        </section>
      )}
      <Share product={product} text={text} />
    </div>
  );
}
