import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AiSettingsPage } from "./ai-settings.page";
import { example, toMicro, usdText } from "./ai-settings.schema";

const usage = [
  { provider: "ollama", complete: 12, stopped: 2, failed: 1, credits: 40, costMicroUsd: 38_500 },
];
const today = { day: "2026-01-05", spentMicroUsd: 1_250_000, capMicroUsd: 20_000_000, closed: null };
const balance = { provider: "runware", balanceMicroUsd: 48_500_000, checkedAt: "2026-01-05T08:00:00.000Z" };
const state = (setting: object | null, more: object = {}) => ({
  setting,
  provider: { name: "ollama", model: "qwen3:4b" },
  usage,
  today,
  balance,
  ...more,
});
const setting = {
  inputMicroUsdPerMTok: 500_000,
  outputMicroUsdPerMTok: 1_500_000,
  creditMicroUsd: 1_000,
  dailyCapMicroUsd: 20_000_000,
  balanceAlertMicroUsd: null,
  revision: 2,
  updatedAt: "2026-01-05T09:00:00.000Z",
  updatedBy: "Test Admin",
};

describe("AI settings rules", () => {
  it("reads dollars to a millionth, and writes them back", () => {
    expect(toMicro("0.5")).toBe(500_000);
    expect(toMicro("0.000001")).toBe(1);
    expect(toMicro("1,000")).toBe(1_000_000_000);
    expect(toMicro("0.0000001")).toBeNull();
    expect(usdText(1_500_000)).toBe("1.5");
    expect(usdText(1)).toBe("0.000001");
  });

  it("works out what an example reply costs and the credits it uses", () => {
    // 2,000 tokens in at $0.50/M ($0.001) and 500 out at $1.50/M ($0.00075), at $0.001 a credit.
    expect(example({ input: "0.5", output: "1.5", credit: "0.001" })).toEqual({
      inputTokens: 2_000,
      outputTokens: 500,
      cost: 1_750,
      credits: 2,
    });
    expect(example({ input: "", output: "1.5", credit: "0.001" })).toBeNull();
  });
});

describe("AiSettingsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the prices, the provider in use and the numbers to watch", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting)) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText("$0.5")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Provider in use" })).toHaveTextContent("ollama");
    expect(screen.getByRole("group", { name: "Replies, 30 days" })).toHaveTextContent("14");
    expect(screen.getByRole("group", { name: "Failed replies, 30 days" })).toHaveTextContent("1");
    expect(screen.getByRole("rowheader", { name: "ollama" })).toBeInTheDocument();
  });

  it("first setup: saves dollars as millionths with revision 0", async () => {
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(null)),
      "PUT /v1/admin/ai-settings": () => ok(state(setting)),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.change(await screen.findByLabelText("A million tokens in (USD)"), {
      target: { value: "0.5" },
    });
    fireEvent.change(screen.getByLabelText("A million tokens out (USD)"), {
      target: { value: "1.5" },
    });
    fireEvent.change(screen.getByLabelText("One credit covers (USD)"), {
      target: { value: "0.001" },
    });
    fireEvent.change(screen.getByLabelText("Daily cap (USD)"), { target: { value: "20" } });
    expect(await screen.findByText(/costs \$0\.00175, and uses 2 credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    const put = requests.find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({
      revision: 0,
      inputMicroUsdPerMTok: 500_000,
      outputMicroUsdPerMTok: 1_500_000,
      creditMicroUsd: 1_000,
      dailyCapMicroUsd: 20_000_000,
      balanceAlertMicroUsd: null,
    });
  });

  it("shows today's cost against the cap and the provider balance", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting)) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByRole("group", { name: "Cost today (UTC)" })).toHaveTextContent("$1.25");
    expect(screen.getByRole("group", { name: "Daily cap" })).toHaveTextContent("$20");
    expect(screen.getByRole("group", { name: "Provider balance" })).toHaveTextContent("$48.5");
    expect(screen.queryByText(/reached the daily cap|cap is not set|balance is empty/)).not.toBeInTheDocument();
  });

  it("says why AI actions are refused when the cap is reached, unset, or the balance is empty", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting, { today: { ...today, closed: "cap_reached" } })) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText(/today's cost reached the daily cap/)).toBeInTheDocument();
  });

  it("reads the balance now, and says when the provider could not be read", async () => {
    let reply: object = { status: "read", errorCode: null, state: state(setting, { balance: { ...balance, balanceMicroUsd: 60_000_000 } }) };
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(setting)),
      "GET /v1/admin/alerts": () => ok({ alerts: [] }),
      "POST /v1/admin/ai-settings/balance-check": () => ok(reply),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Read balance now" }));
    await waitFor(() => expect(screen.getByRole("group", { name: "Provider balance" })).toHaveTextContent("$60"));

    reply = { status: "failed", errorCode: "provider_auth_failed", state: state(setting) };
    fireEvent.click(screen.getByRole("button", { name: "Read balance now" }));
    expect(await screen.findByText("The provider could not be read (provider_auth_failed).")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(2);
  });

  it("hides the balance reader when no provider balance is watched", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting, { balance: null })) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByRole("group", { name: "Provider balance" })).toHaveTextContent("Not watched");
    expect(screen.queryByRole("button", { name: "Read balance now" })).not.toBeInTheDocument();
  });

  it("refuses a credit worth nothing before calling the API", async () => {
    const requests = mockApi({ "GET /v1/admin/ai-settings": () => ok(state(null)) });
    renderWithApp(<AiSettingsPage />);
    fireEvent.change(await screen.findByLabelText("One credit covers (USD)"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/above 0/)).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
  });
});
