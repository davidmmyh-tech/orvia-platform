import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, ok, renderWithApp } from "@/test/render";
import { AiSettingsPage } from "./ai-settings.page";
import { example, toMicro, usdText } from "./ai-settings.schema";

const usage = [
  { provider: "ollama", complete: 12, stopped: 2, failed: 1, credits: 40, costMicroUsd: 38_500 },
];
const state = (setting: object | null) => ({
  setting,
  provider: { name: "ollama", model: "qwen3:4b" },
  usage,
});
const setting = {
  inputMicroUsdPerMTok: 500_000,
  outputMicroUsdPerMTok: 1_500_000,
  creditMicroUsd: 1_000,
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
    expect(await screen.findByText(/costs \$0\.00175, and uses 2 credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    const put = requests.find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({
      revision: 0,
      inputMicroUsdPerMTok: 500_000,
      outputMicroUsdPerMTok: 1_500_000,
      creditMicroUsd: 1_000,
    });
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
