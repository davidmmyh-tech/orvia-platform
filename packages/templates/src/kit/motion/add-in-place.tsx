"use client";

import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import type { AddWord, AddWords } from "../add-words.ts";
import type { ProductPickView } from "../catalog.ts";
import { BuyForm, Price } from "../catalog-parts.tsx";
import type { StoreTextKey } from "../view-types.ts";
import { CART_CHANGED } from "./cart-count.tsx";

/**
 * Adding to the cart without leaving the page (.claude/skills/templates/behaviour.md): one for a
 * whole page, listening for the kit's own forms and links (`QuickAdd`, `BuyBox`), so a card stays
 * plain markup. A form that adds is sent in place, then the cart's count follows and a line says
 * what was added, with the way to the cart; a card whose product has something to choose opens
 * its choices in a dialog. With no script the form leads to the cart and the card to the
 * product's page. `sample`: a store that sells nothing (the demo): nothing is sent, and it says so.
 */
const NOTICE_MS = 6000;
const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main";
const chip = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-store border px-3 text-sm transition ${ring}`;

type Answer = { kind: "added"; count: number } | { kind: "problem"; problem: string };

/** One adding form sent to the store's own host, which answers in JSON when asked to. */
async function send(form: HTMLFormElement): Promise<Answer> {
  try {
    const res = await fetch(form.action, { method: "POST", body: new FormData(form), credentials: "same-origin", headers: { accept: "application/json" } });
    const body = (await res.json()) as { count?: unknown; problem?: unknown };
    if (res.ok && typeof body.count === "number") return { kind: "added", count: body.count };
    return { kind: "problem", problem: typeof body.problem === "string" ? body.problem : "failed" };
  } catch {
    return { kind: "problem", problem: "failed" };
  }
}

export function AddInPlace({ words, cartHref, sample }: { words: AddWords; cartHref: string; sample: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState<{ from: string; href: string; title: string } | null>(null);
  const [notice, setNotice] = useState<{ title: string; text: string; added: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    const said = (key: string): string => words[`cart.problem.${key}` as AddWord] ?? words["cart.problem.failed"];
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || form.dataset.addToCart === undefined) return;
      event.preventDefault();
      // One press adds once, and never a choice whose price is still on its way.
      if (form.closest("[aria-busy=true]")) return;
      const title = form.dataset.addToCart;
      const inDialog = dialog.current?.contains(form) ?? false;
      setProblem(null);
      const done = (text: string, added: boolean) => {
        if (inDialog && !added) return setProblem(text);
        if (inDialog) dialog.current?.close();
        setNotice({ title, text, added });
      };
      if (sample) return done(words["cart.added.sample"], true);
      form.setAttribute("aria-busy", "true");
      void send(form).then((answer) => {
        form.removeAttribute("aria-busy");
        if (answer.kind === "problem") return done(said(answer.problem), false);
        window.dispatchEvent(new CustomEvent<number>(CART_CHANGED, { detail: answer.count }));
        done(words["cart.added"], true);
      });
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[data-pick]") : null;
      if (!link) return;
      event.preventDefault();
      setProblem(null);
      setPicking({ from: link.dataset.pick!, href: link.href, title: link.dataset.pickTitle ?? "" });
      dialog.current?.showModal();
    };
    // Before the store's in-place navigation, which leaves alone what is already answered.
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [sample, words]);

  // The line leaves by itself, but never from under a pointer or the keyboard.
  useEffect(() => {
    if (!notice) return;
    const timer = setInterval(() => {
      if (!line.current?.matches(":hover, :focus-within")) setNotice(null);
    }, NOTICE_MS);
    return () => clearInterval(timer);
  }, [notice]);

  // The page behind stays where it is while the dialog is open.
  useEffect(() => {
    if (!picking) return;
    const { style } = document.documentElement;
    const was = style.overflow;
    style.overflow = "hidden";
    return () => {
      style.overflow = was;
    };
  }, [picking]);

  return (
    <>
      <dialog
        ref={dialog}
        aria-label={picking?.title || words["pick.title"]}
        onClose={() => setPicking(null)}
        onClick={(event) => {
          // A press beside the dialog closes it, and so does a link out of it.
          if (event.target === event.currentTarget || (event.target as Element).closest("a[href]")) close();
        }}
        className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-store bg-s-bg p-0 text-s-ink shadow-2xl backdrop:bg-black/50 sm:my-auto sm:w-[44rem] sm:max-w-[calc(100vw-3rem)]"
      >
        {picking && <Pick key={picking.from} picking={picking} words={words} problem={problem} onChoose={() => setProblem(null)} onClose={close} />}
      </dialog>
      <div ref={line} role="status" className="fixed start-3 end-20 bottom-4 z-40 sm:start-6 sm:end-auto sm:bottom-6 sm:w-96">
        {notice && (
          <div className="flex items-center gap-3 rounded-store bg-s-ink p-3 ps-4 text-s-bg shadow-xl">
            <p className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-bold">{notice.title}</span>
              <span>{notice.text}</span>
            </p>
            {notice.added && (
              <a href={cartHref} rel="nofollow" onClick={() => setNotice(null)} className="inline-flex min-h-11 shrink-0 items-center rounded-store bg-s-bg px-4 text-sm font-bold text-s-ink transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-bg">
                {words["cart.view"]}
              </a>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** One product's choices, asked of the store's host: every price and what can be bought is its answer, for each choice. */
function Pick({ picking, words, problem, onChoose, onClose }: { picking: { from: string; href: string; title: string }; words: AddWords; problem: string | null; onChoose: () => void; onClose: () => void }) {
  const id = useId();
  const [variant, setVariant] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [view, setView] = useState<ProductPickView | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const asked = new AbortController();
    setState("loading");
    fetch(variant ? `${picking.from}&variant=${encodeURIComponent(variant)}` : picking.from, { signal: asked.signal, credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const product = (await res.json()) as ProductPickView;
        setView(product);
        setState("ready");
      })
      .catch(() => {
        if (!asked.signal.aborted) setState("failed");
      });
    return () => asked.abort();
  }, [picking.from, variant, again]);

  const text = (key: StoreTextKey): string => words[key as AddWord];
  const details = (
    <a href={view?.href ?? picking.href} className={`inline-flex min-h-11 items-center text-sm font-medium text-s-link underline-offset-4 hover:underline ${ring}`}>
      {words["pick.details"]}
    </a>
  );
  const frame = (children: ReactNode) => (
    <div className="relative p-4 sm:p-6">
      <button type="button" onClick={onClose} aria-label={words["pick.close"]} className={`absolute end-2 top-2 z-10 inline-flex size-11 items-center justify-center rounded-full bg-s-bg text-s-ink transition hover:bg-s-soft ${ring}`}>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      {children}
    </div>
  );

  if (state === "failed")
    return frame(
      <div role="alert" className="space-y-3 pe-10">
        <p className="font-bold">{picking.title}</p>
        <p>{words["pick.failed"]}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => setAgain((n) => n + 1)} className={`min-h-11 rounded-store bg-s-main px-5 font-bold text-s-on-main ${ring}`}>
            {words["cart.retry"]}
          </button>
          {details}
        </div>
      </div>,
    );
  if (!view)
    return frame(
      <div role="status" className="grid min-h-72 gap-5 sm:grid-cols-2">
        <span className="sr-only">{words["pick.loading"]}</span>
        <span className="aspect-square animate-pulse rounded-store bg-s-soft motion-reduce:animate-none" />
        <span className="space-y-3 pt-10">
          <span className="block h-6 w-3/4 animate-pulse rounded-store bg-s-soft motion-reduce:animate-none" />
          <span className="block h-6 w-1/3 animate-pulse rounded-store bg-s-soft motion-reduce:animate-none" />
        </span>
      </div>,
    );

  return frame(
    <div aria-busy={state === "loading"} className="grid gap-x-6 gap-y-4 transition-opacity aria-busy:opacity-60 sm:grid-cols-2">
      <div className="mx-auto aspect-square w-40 overflow-hidden rounded-store sm:w-full">
        {view.picture && <img src={view.picture.src} {...(view.picture.srcSet ? { srcSet: view.picture.srcSet, sizes: "20rem" } : {})} alt={view.alt} className="size-full object-contain" />}
      </div>
      <div className="space-y-4">
        <div className="space-y-2 sm:pe-10">
          <h2 className="font-s-heading text-xl leading-snug font-bold">{view.title}</h2>
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            <Price price={view.price} compareAt={view.compareAt} from={false} text={text} />
            {view.saving && view.available && <span className="rounded-store bg-s-accent px-2 py-0.5 text-xs font-bold text-s-on-accent">{view.saving}</span>}
          </div>
        </div>
        {view.options.map((option, at) => (
          <div key={option.name} role="group" aria-labelledby={`${id}-${String(at)}`} className="space-y-2">
            <p id={`${id}-${String(at)}`} className="text-sm font-bold">
              {option.name}
            </p>
            <div className="flex flex-wrap gap-2">
              {option.values.map((value) => (
                <button
                  key={value.label}
                  type="button"
                  aria-pressed={value.chosen}
                  disabled={!value.variantId}
                  onClick={() => {
                    if (value.chosen) return;
                    onChoose();
                    setVariant(value.variantId);
                  }}
                  className={`${chip} ${value.chosen ? "border-s-ink bg-s-ink text-s-bg" : "border-s-line hover:border-s-ink"} ${value.available ? "" : "line-through opacity-60"}`}
                >
                  {value.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        {problem && (
          <p role="alert" className="rounded-store border border-s-line bg-s-soft p-3 text-sm">
            {problem}
          </p>
        )}
        {view.buy ? <BuyForm buy={view.buy} title={view.title} id={`${id}-buy`} text={text} /> : <p className="rounded-store bg-s-soft p-3 text-sm">{words["product.unavailable"]}</p>}
        {details}
      </div>
    </div>,
  );
}
