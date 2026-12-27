import type { ProductView } from "../../kit/catalog.ts";
import { BuyBox, Options, Price, Share } from "../../kit/catalog-parts.tsx";
import { Paragraphs, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { PremiereSettings } from "../schema.ts";
import { Credits } from "./parts.tsx";

type Text = ViewProps<PremiereSettings>["text"];
/** How many frames stand side by side in the strip, by how many there are. */
const STRIP = ["", "grid-cols-2", "grid-cols-2", "grid-cols-3", "grid-cols-4"];

/** The product's pictures: the first large, the others in a strip under it as a film's frames. Every one is a plain picture: no script needed to see them. */
export function Gallery({ product, name, text, eager = false }: { product: ProductView; name: string; text: Text; eager?: boolean }) {
  const [first, ...rest] = product.pictures;
  const shown = rest.slice(0, 8);
  return (
    <div className="space-y-3">
      <div className="aspect-square w-full overflow-hidden rounded-store bg-s-soft">{first ? <Picture picture={first.picture} alt={first.alt} eager={eager} sizes="(min-width: 1024px) 60vw, 100vw" /> : <PicturePlaceholder name={product.title || name} />}</div>
      {shown.length > 0 && (
        <ul aria-label={text("product.pictures.label")} className={`grid gap-3 ${STRIP[Math.min(shown.length, 4)]}`}>
          {shown.map((item) => (
            <li key={item.picture.src} className="aspect-square overflow-hidden rounded-store bg-s-soft">
              <Picture picture={item.picture} alt={item.alt} sizes="(min-width: 1024px) 20vw, 50vw" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What buys the product: its name, price, choices and button, then what it says of itself. `heading`: its name's level on this page. */
export function BuyPanel({ product, text, heading }: { product: ProductView; text: Text; heading: "h1" | "h3" }) {
  const Title = heading;
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Title className="font-s-heading text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">{product.title}</Title>
        <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
      </div>
      {product.description && <Paragraphs text={product.description} className="text-lg text-s-muted" />}
      {product.options.length > 0 && <Options product={product} />}
      <BuyBox product={product} text={text} />
      {product.specs.length > 0 && (
        <section aria-labelledby="specs-title" className="border-t border-s-line pt-7">
          <h2 id="specs-title" className="sr-only">
            {text("product.specs")}
          </h2>
          <Credits items={product.specs} tight />
        </section>
      )}
      <Share product={product} text={text} />
    </div>
  );
}
