import { cookies } from "next/headers";
import { accountPageOf, accountProblemOf, accountStepAddress, readAccountForm, SHOPPER_COOKIE, shopperCookie, shopperToken } from "@/lib/account-rules";
import { CART_COOKIE, cartCookie, cartToken } from "@/lib/cart-rules";
import { forward } from "@/lib/forward";
import { settings } from "@/lib/settings";
import { fromOwnOrigin, shopperIp } from "@/lib/shopper-request";
import { callApi } from "@/lib/storefront-api";
import { resolveStore } from "@/lib/stores";

type Params = { params: Promise<{ store: string }> };

const goTo = (location: string, ...cookies: string[]): Response => {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
};
const isSecure = (request: Request) => new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";

/** Everything the store keeps about the signed-in shopper, as a file (docs/features/commerce/shopper-accounts.md). Signed out: the account page. */
export async function GET(request: Request, { params }: Params): Promise<Response> {
  const session = shopperToken((await cookies()).get(SHOPPER_COOKIE)?.value);
  const { page } = accountPageOf(new URL(request.url).searchParams.get("page"));
  if (!session) return goTo(page);
  const res = await forward(request, (await params).store, "/account/export", null, session);
  if (res.status === 401) return goTo(page, shopperCookie(null, isSecure(request)));
  if (!res.ok) return goTo(accountStepAddress(page, { step: "email" }, "failed"));
  const data = ((await res.json()) as { data: unknown }).data;
  return new Response(JSON.stringify(data, null, 2), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="account.json"', "cache-control": "no-store" } });
}

/**
 * The account's forms, posted by its page, which has no script: ask for a code, sign in with it,
 * sign out, remove a saved address, delete the account. Then back to the page, with what went
 * wrong said there. The checkout's form sends JSON instead, to save the address it was given.
 */
export async function POST(request: Request, { params }: Params): Promise<Response> {
  const slug = (await params).store;
  const jar = await cookies();
  const session = shopperToken(jar.get(SHOPPER_COOKIE)?.value);
  if (request.headers.get("content-type")?.startsWith("application/json")) return forward(request, slug, "/account/addresses", null, session);

  if (!fromOwnOrigin(request.method, request.headers.get("origin"), request.headers.get("host"))) return new Response(null, { status: 403 });
  const data = await request.formData().catch(() => new FormData());
  const { page, language } = accountPageOf(data.get("page"));
  const form = readAccountForm(data);
  if (!form) return goTo(accountStepAddress(page, { step: "email" }, "failed"));
  const found = await resolveStore(slug);
  if (found.kind !== "store") return goTo(accountStepAddress(page, { step: "email" }, "closed"));

  const secure = isSecure(request);
  const call = { storeId: found.id, shopperIp: shopperIp(request.headers.get("x-forwarded-for"), settings().trustedProxies), shopperSession: session, contentType: "application/json" };
  const back = form.kind === "signIn" ? { step: "code" as const, email: form.email } : { step: "email" as const };
  let res: Response;
  try {
    switch (form.kind) {
      case "ask":
        res = await callApi("/account/code", { ...call, method: "POST", body: JSON.stringify({ email: form.email, language: language ?? found.language }) });
        break;
      case "signIn":
        res = await callApi("/account/session", { ...call, method: "POST", cartToken: cartToken(jar.get(CART_COOKIE)?.value), body: JSON.stringify({ email: form.email, code: form.code }) });
        break;
      case "signOut":
        res = await callApi("/account/session", { ...call, method: "DELETE", contentType: null });
        break;
      case "removeAddress":
        res = await callApi(`/account/addresses/${form.addressId}`, { ...call, method: "DELETE", contentType: null });
        break;
      case "delete":
        res = await callApi("/account", { ...call, method: "DELETE", contentType: null });
        break;
    }
  } catch {
    return goTo(accountStepAddress(page, back, "failed"));
  }
  if (!res.ok) {
    const errorCode = ((await res.json().catch(() => null)) as { errorCode?: string } | null)?.errorCode;
    const problem = accountProblemOf(res.status, errorCode);
    // A session that ended: its cookie goes too.
    return problem === "signedOut" ? goTo(accountStepAddress(page, { step: "email" }, problem), shopperCookie(null, secure)) : goTo(accountStepAddress(page, back, problem));
  }
  switch (form.kind) {
    case "ask":
      return goTo(accountStepAddress(page, { step: "code", email: form.email }));
    case "signIn": {
      const made = ((await res.json()) as { data: { session: string } }).data.session;
      // The guest cart joined the account's: its cookie has nothing left to open.
      return goTo(page, shopperCookie(made, secure), cartCookie(null, secure));
    }
    case "signOut":
      return goTo(page, shopperCookie(null, secure));
    case "delete":
      return goTo(`${page}?done=deleted`, shopperCookie(null, secure));
    default:
      return goTo(page);
  }
}
