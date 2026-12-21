import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithRouter } from "@/test/render";
import { revenue } from "../../shared/order-test-fixtures";
import { costSchema } from "./cost.schema";
import { RevenuePage } from "./revenue.page";

const BASE = "/v1/workspaces/w1/revenue";
const show = () => renderWithRouter(<RevenuePage workspaceId="w1" websiteLink={(label) => <a href="/website">{label}</a>} />, "/w/w1/revenue");

describe("RevenuePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(revenue)) });
    await show();
    expect(await screen.findByText(/We couldn't load your revenue\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Campaigns" })).toBeInTheDocument();
  });

  it("tells a member it is not theirs to see", async () => {
    mockApi({ [`GET ${BASE}`]: () => apiError(403, "forbidden") });
    await show();
    expect(await screen.findByText(/We couldn't load your revenue\./, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says what to do when nothing came yet", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok({ ...revenue, campaigns: [], others: [] }) });
    await show();
    expect(await screen.findByText(/No orders or visits in this period\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get your links" })).toHaveAttribute("href", "/w/w1/channels");
  });

  it("shows a campaign's channels, says which sales were typed, and what came back for its cost", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(revenue) });
    await show();
    const winter = within(await screen.findByRole("article", { name: "Winter launch" }));
    expect(winter.getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1");
    expect(winter.getByText(/2\.5 times its cost/)).toBeInTheDocument();
    const facebook = winter.getByText("Facebook").closest("tr")!;
    expect(facebook).toHaveTextContent(/500\.00/);
    expect(facebook).toHaveTextContent("10%");
    expect(facebook).toHaveTextContent("1 (25%)");
    const typed = winter.getByText("Typed by you").closest("tr")!;
    expect(typed).toHaveTextContent("Instagram");
    expect(typed).toHaveTextContent("—");
    expect(screen.getByText("Direct or not known")).toBeInTheDocument();
  });

  it("opens a channel's posts, and says when the post is not known", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(revenue) });
    await show();
    const toggle = await screen.findByRole("button", { name: "By post" });
    expect(screen.queryByText("Post not known")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Warm sets for cold days" })).toHaveAttribute("href", "https://social.example.test/p/1");
    expect(screen.getByText("Post not known").closest("tr")).toHaveTextContent(/200\.00/);
  });

  it("saves what a campaign cost, and takes it away when left empty", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(revenue), [`PUT ${BASE}/campaigns/c1/cost`]: () => ({ status: 204 }) });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "Change its cost" }));
    const field = await screen.findByLabelText("Cost (EGP)");
    expect(field).toHaveValue("250.00");
    fireEvent.change(field, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const put = requests.find((request) => request.method === "PUT")!;
    expect(await put.clone().json()).toEqual({ cost: null });
  });

  it("keeps what was typed when the cost cannot be saved", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(revenue), [`PUT ${BASE}/campaigns/c1/cost`]: () => apiError(500, "internal_error") });
    await show();
    fireEvent.click(await screen.findByRole("button", { name: "Change its cost" }));
    fireEvent.change(await screen.findByLabelText("Cost (EGP)"), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByLabelText("Cost (EGP)")).toHaveValue("300");
  });

  it("reads in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(revenue) });
    await show();
    expect(await screen.findByRole("heading", { name: "الإيرادات", level: 1 })).toBeInTheDocument();
    expect(await screen.findByText("دخّلته بنفسك")).toBeInTheDocument();
  });
});

describe("a campaign's cost", () => {
  it("is empty or more than nothing, within the API's bound", () => {
    const fits = (cost: string) => costSchema(2).safeParse({ cost }).success;
    expect(["", "0.01", "250", "10000000"].map(fits)).toEqual([true, true, true, true]);
    expect(["0", "-5", "abc", "1.234", "10000001"].map(fits)).toEqual([false, false, false, false, false]);
  });
});
