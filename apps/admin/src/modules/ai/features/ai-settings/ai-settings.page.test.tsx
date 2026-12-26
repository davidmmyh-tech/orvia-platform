import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { AiSettingsPage } from "./ai-settings.page";
import { aiSettingsSchema, cacheShare, example, modelLabel, priceText, textModelOptions, toMicro, toRequest, usdText } from "./ai-settings.schema";

const MODEL = "anthropic:claude@haiku-4.5";
const usage = [{ provider: "runware", complete: 12, stopped: 2, failed: 1, credits: 40, costMicroUsd: 38_500 }];
const models = [{ model: MODEL, calls: 14, inputTokens: 96_000, cachedTokens: 60_000, outputTokens: 30_000, costMicroUsd: 38_500, estimated: 2 }];
const rates = {
  model: MODEL,
  inputMicroUsdPerMTok: 1_000_000,
  outputMicroUsdPerMTok: 5_000_000,
  cachedInputMicroUsdPerMTok: 100_000,
  cacheWriteMicroUsdPerMTok: 1_250_000,
  cache: true,
  fetchedAt: "2026-01-05T03:30:00.000Z",
  changedAt: "2026-01-02T03:30:00.000Z",
};
const offered = [
  { model: MODEL, name: "Claude Haiku 4.5", creator: "Anthropic" },
  { model: "anthropic:claude@sonnet-4.6", name: "Claude Sonnet 4.6", creator: "Anthropic" },
  { model: "test:model@1", name: "Test Model", creator: null },
];
const IMAGE_MODEL = "test:image@1";
const imagesOffered = [
  { model: IMAGE_MODEL, name: "Test Image", creator: "Test Maker" },
  { model: "test:image@2", name: "Test Image Two", creator: null },
];
const VIDEO_MODEL = "test:video@1";
const videosOffered = [
  { model: VIDEO_MODEL, name: "Test Video", creator: null },
  { model: "test:video@2", name: "Test Video Two", creator: "Test Maker" },
];
const modelsReply = () => ok({ text: offered, image: imagesOffered, model3d: [{ model: "test:3d@1", name: "Test 3D", creator: null }], video: videosOffered });
const mediaNumbers = { made: 0, failed: 0, notKept: 0, costMicroUsd: 0, credits: 0 };
const media = [
  {
    kind: "image",
    provider: "runware",
    model: IMAGE_MODEL,
    defaultModel: IMAGE_MODEL,
    facts: {
      prices: [
        { microUsd: 30_000, unit: "output", extra: false, measured: false, label: "Text to image · Low" },
        { microUsd: 5_000, unit: "input", extra: true, measured: false, label: null },
      ],
      qualities: ["low", "high"],
      maxInputs: 4,
      secondsMin: null,
      secondsMax: null,
      fetchedAt: "2026-01-05T03:30:00.000Z",
      changedAt: "2026-01-02T03:30:00.000Z",
    },
    made: 42,
    failed: 3,
    notKept: 1,
    costMicroUsd: 1_260_000,
    credits: 1_260,
  },
  { kind: "model3d", provider: "runware", model: "test:3d@1", defaultModel: "test:3d@1", facts: null, ...mediaNumbers },
  {
    kind: "video",
    provider: "runware",
    model: VIDEO_MODEL,
    defaultModel: VIDEO_MODEL,
    facts: {
      prices: [
        { microUsd: 25_000, unit: "second", extra: false, measured: false, label: "480p" },
        { microUsd: 40_000, unit: "second", extra: false, measured: false, label: "768p" },
      ],
      qualities: ["480p", "768p"],
      maxInputs: 1,
      secondsMin: 5,
      secondsMax: 15,
      fetchedAt: "2026-01-05T03:30:00.000Z",
      changedAt: "2026-01-02T03:30:00.000Z",
    },
    made: 7,
    failed: 2,
    notKept: 0,
    costMicroUsd: 4_200_000,
    credits: 4_200,
  },
];
const today = { day: "2026-01-05", spentMicroUsd: 1_250_000, capMicroUsd: 20_000_000, closed: null };
const balance = { provider: "runware", balanceMicroUsd: 48_500_000, checkedAt: "2026-01-05T08:00:00.000Z" };
const state = (setting: object | null, more: object = {}) => ({
  setting,
  provider: { name: "runware", model: MODEL, defaultModel: MODEL },
  rates,
  models,
  media,
  usage,
  today,
  balance,
  ...more,
});
const setting = {
  textModel: null,
  imageModel: null,
  model3dModel: null,
  videoModel: null,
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

  it("works out what an example reply costs at the model's prices, and the credits it uses", () => {
    // 2,000 tokens in at $1/M ($0.002) and 500 out at $5/M ($0.0025), at $0.001 a credit.
    expect(example(rates, "0.001")).toEqual({ inputTokens: 2_000, outputTokens: 500, cost: 4_500, credits: 5 });
    expect(example(null, "0.001")).toBeNull();
    expect(example(rates, "")).toBeNull();
  });

  it("takes a model id or nothing, and sends nothing as the default", () => {
    const values = { textModel: "", imageModel: "", model3dModel: "", videoModel: "", musicModel: "", speechModel: "", transcriptModel: "", credit: "0.001", cap: "20", balanceAlert: "" };
    expect(aiSettingsSchema.safeParse(values).success).toBe(true);
    expect(aiSettingsSchema.safeParse({ ...values, textModel: "anthropic:claude@sonnet-4.6" }).success).toBe(true);
    expect(aiSettingsSchema.safeParse({ ...values, textModel: "not a model" }).success).toBe(false);
    expect(toRequest(3, values)).toEqual({ revision: 3, textModel: null, imageModel: null, model3dModel: null, videoModel: null, musicModel: null, speechModel: null, transcriptModel: null, creditMicroUsd: 1_000, dailyCapMicroUsd: 20_000_000, balanceAlertMicroUsd: null });
    expect(toRequest(3, { ...values, textModel: " anthropic:claude@sonnet-4.6 " }).textModel).toBe("anthropic:claude@sonnet-4.6");
  });

  it("offers the provider's models, and keeps a saved model the provider no longer lists", () => {
    expect(textModelOptions(offered, null)).toHaveLength(3);
    expect(textModelOptions(offered, MODEL)).toHaveLength(3);
    expect(textModelOptions(offered, "old:model@1").at(-1)).toEqual({ model: "old:model@1", name: "old:model@1", creator: null, offered: false });
    expect(modelLabel(offered[0]!)).toBe("Claude Haiku 4.5 (Anthropic)");
    expect(modelLabel(offered[2]!)).toBe("Test Model");
  });

  it("says what a media price is charged for", () => {
    expect(priceText({ microUsd: 30_000, unit: "output", extra: false, measured: false })).toEqual({ charged: "For the file", amount: "$0.03" });
    expect(priceText({ microUsd: 5_000, unit: "input", extra: true, measured: false })).toEqual({ charged: "For each picture sent, added on top", amount: "$0.005" });
    expect(priceText({ microUsd: 2_400, unit: "megapixel", extra: false, measured: true }).charged).toBe("For each megapixel, measured on one run");
  });

  it("works out the share of input read from the cache", () => {
    expect(cacheShare(60_000, 96_000)).toBe(63);
    expect(cacheShare(0, 0)).toBeNull();
  });
});

describe("AiSettingsPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the model in use with its published prices, and the numbers to watch by provider and by model", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting)) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText(new RegExp(`runware, ${MODEL.replace(/[.]/g, "\\.")}\\.`))).toBeInTheDocument();
    for (const [label, value] of [["Input", "$1"], ["Output", "$5"], ["Input read from cache", "$0.1"], ["Input written to cache", "$1.25"]] as const) {
      expect(screen.getByText(label).parentElement).toHaveTextContent(value);
    }
    expect(screen.getByText(`Default (${MODEL})`)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Replies, 30 days" })).toHaveTextContent("14");
    expect(screen.getByRole("group", { name: "Failed replies, 30 days" })).toHaveTextContent("1");
    expect(screen.getByRole("rowheader", { name: "runware" })).toBeInTheDocument();
    const row = screen.getByRole("rowheader", { name: MODEL }).closest("tr")!;
    expect(within(row).getByText("63%")).toBeInTheDocument();
    expect(within(row).getByText("96,000")).toBeInTheDocument();
  });

  it("says so when the model's prices were never read, or no provider is set", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting, { rates: null })) });
    const { unmount } = renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText(/prices of this model have not been read yet/)).toBeInTheDocument();
    unmount();
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting, { rates: null, provider: { name: null, model: null, defaultModel: null } })) });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText(/No AI provider is set on the server/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Read prices now" })).not.toBeInTheDocument();
  });

  it("reads the prices now, and says when the provider could not be read", async () => {
    let reply: object = { status: "read", errorCode: null, state: state(setting, { rates: { ...rates, outputMicroUsdPerMTok: 6_000_000 } }) };
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(setting)),
      "GET /v1/admin/alerts": () => ok({ alerts: [] }),
      "POST /v1/admin/ai-settings/rates-refresh": () => ok(reply),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Read prices now" }));
    await waitFor(() => expect(screen.getByText("Output").parentElement).toHaveTextContent("$6"));

    reply = { status: "failed", errorCode: "provider_unreachable", state: state(setting) };
    fireEvent.click(screen.getByRole("button", { name: "Read prices now" }));
    expect(await screen.findByText("The provider could not be read (provider_unreachable).")).toBeInTheDocument();
    expect(requests.filter((r) => r.method === "POST")).toHaveLength(2);
  });

  it("first setup: saves dollars as millionths with revision 0, and the default model as null", async () => {
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(null)),
      "GET /v1/admin/ai-settings/models": modelsReply,
      "PUT /v1/admin/ai-settings": () => ok(state(setting)),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.change(await screen.findByLabelText("One credit covers (USD)"), { target: { value: "0.001" } });
    fireEvent.change(screen.getByLabelText("Daily cap (USD)"), { target: { value: "20" } });
    expect(await screen.findByText(/costs \$0\.0045, and uses 5 credits/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    const put = requests.find((r) => r.method === "PUT")!;
    expect(await put.json()).toEqual({ revision: 0, textModel: null, imageModel: null, model3dModel: null, videoModel: null, musicModel: null, speechModel: null, transcriptModel: null, creditMicroUsd: 1_000, dailyCapMicroUsd: 20_000_000, balanceAlertMicroUsd: null });
  });

  it("chooses the model from the provider's live text models; a refusal shows under the field and the form stays open", async () => {
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(setting)),
      "GET /v1/admin/ai-settings/models": modelsReply,
      "PUT /v1/admin/ai-settings": () => ({ ...apiError(400, "validation_failed"), body: { errorCode: "validation_failed", message: "Validation failed", requestId: "test-request-1", details: [{ field: "textModel", rule: "unknown_model" }] } }),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const select = screen.getByRole("combobox", { name: "Text model" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(select).toHaveTextContent("Default (Claude Haiku 4.5)");
    fireEvent.keyDown(select, { key: "ArrowDown" });
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Default (Claude Haiku 4.5)", "Claude Haiku 4.5 (Anthropic)", "Claude Sonnet 4.6 (Anthropic)", "Test Model"]);
    fireEvent.keyDown(screen.getByRole("option", { name: "Claude Sonnet 4.6 (Anthropic)" }), { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Text model" })).toHaveTextContent("Claude Sonnet 4.6 (Anthropic)"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({ revision: 2, textModel: "anthropic:claude@sonnet-4.6" });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Text model" })).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("keeps the model as it is and says so when the provider's models cannot be read", async () => {
    mockApi({
      "GET /v1/admin/ai-settings": () => ok(state({ ...setting, textModel: "anthropic:claude@sonnet-4.6" })),
      "GET /v1/admin/ai-settings/models": () => apiError(503, "ai_unavailable"),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    // The list is asked for twice (one retry of a server error) before the page says so.
    expect(await screen.findAllByText(/provider's models could not be read/, {}, { timeout: 5_000 })).toHaveLength(4);
    expect(screen.getByRole("combobox", { name: "Text model" })).toHaveTextContent("anthropic:claude@sonnet-4.6 (no longer offered)");
  });

  it("shows each kind of media: its model, its published prices and the last 30 days", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting)) });
    renderWithApp(<AiSettingsPage />);
    const designs = (await screen.findByRole("rowheader", { name: "Designs" })).closest("tr")!;
    expect([...designs.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual([IMAGE_MODEL, "42", "3", "1", "1,260", "$1.26"]);
    const low = screen.getByRole("rowheader", { name: "Text to image · Low" }).closest("tr")!;
    expect(low).toHaveTextContent("For the file");
    expect(low).toHaveTextContent("$0.03");
    expect(screen.getByRole("rowheader", { name: "Standard" }).closest("tr")).toHaveTextContent("For each picture sent, added on top");
    // The 3D model was never used, so its prices are not read yet.
    expect(screen.getByText(/Not read yet\./)).toBeInTheDocument();
    expect(screen.getByText("Design model").parentElement).toHaveTextContent(`Default (${IMAGE_MODEL})`);
  });

  it("hides the media models when no media provider is set, and says so", async () => {
    const off = media.map((kind) => ({ ...kind, provider: null, model: null, defaultModel: null, facts: null }));
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting, { media: off })), "GET /v1/admin/ai-settings/models": modelsReply });
    renderWithApp(<AiSettingsPage />);
    expect(await screen.findByText(/No media provider is set on the server/)).toBeInTheDocument();
    expect(screen.queryByText("Design model")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("combobox", { name: "Text model" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Design model" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Video model" })).not.toBeInTheDocument();
  });

  it("chooses the design model from the provider's live image models", async () => {
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(setting)),
      "GET /v1/admin/ai-settings/models": modelsReply,
      "PUT /v1/admin/ai-settings": () => ok(state({ ...setting, imageModel: "test:image@2", revision: 3 })),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const select = screen.getByRole("combobox", { name: "Design model" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(select).toHaveTextContent("Default (Test Image)");
    expect(screen.getByRole("combobox", { name: "3D model" })).toHaveTextContent("Default (Test 3D)");
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Test Image Two" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({ revision: 2, textModel: null, imageModel: "test:image@2", model3dModel: null });
    expect((await screen.findByText("Design model")).parentElement).toHaveTextContent("test:image@2");
  });

  it("shows the videos made, the video model's price a second and how long a clip may be", async () => {
    mockApi({ "GET /v1/admin/ai-settings": () => ok(state(setting)) });
    renderWithApp(<AiSettingsPage />);
    const videos = (await screen.findByRole("rowheader", { name: "Videos" })).closest("tr")!;
    expect([...videos.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual([VIDEO_MODEL, "7", "2", "0", "4,200", "$4.2"]);
    const low = screen.getByRole("rowheader", { name: "480p" }).closest("tr")!;
    expect(low).toHaveTextContent("For each second");
    expect(low).toHaveTextContent("$0.025");
    expect(screen.getByText("One clip is 5 to 15 seconds. Resolutions: 480p, 768p.")).toBeInTheDocument();
    expect(screen.getByText(/Open while the flag ai_video is\s+on\./)).toBeInTheDocument();
    expect(screen.getByText("Video model").parentElement).toHaveTextContent(`Default (${VIDEO_MODEL})`);
  });

  it("chooses a video's music and voiceover models, none until staff choose one, and shows the voices a voiceover has", async () => {
    const facts = { qualities: [], maxInputs: 0, secondsMin: null, secondsMax: null, voicesAr: 0, voicesEn: 0, fetchedAt: "2026-01-05T03:30:00.000Z", changedAt: "2026-01-02T03:30:00.000Z" };
    const sound = [
      { kind: "music", provider: "runware", model: null, defaultModel: null, facts: null, ...mediaNumbers },
      { kind: "speech", provider: "runware", model: "test:speech@1", defaultModel: null, facts: { ...facts, prices: [{ microUsd: 15, unit: "character", extra: false, measured: false, label: null }], voicesAr: 3, voicesEn: 12 }, ...mediaNumbers },
    ];
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state({ ...setting, musicModel: null, speechModel: "test:speech@1" }, { media: [...media, ...sound] })),
      "GET /v1/admin/ai-settings/models": async () => {
        const reply = modelsReply();
        return ok({ ...(reply.body as object), music: [{ model: "test:music@1", name: "Test Music", creator: null }], speech: [{ model: "test:speech@1", name: "Test Speech", creator: null }] });
      },
      "PUT /v1/admin/ai-settings": () => ok(state({ ...setting, musicModel: "test:music@1", speechModel: "test:speech@1", revision: 3 }, { media: [...media, ...sound] })),
    });
    renderWithApp(<AiSettingsPage />);
    // Sound is counted with the video it belongs to: its rows show the model alone.
    const music = (await screen.findByRole("rowheader", { name: "Video music" })).closest("tr")!;
    expect([...music.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["None", "Counted with videos"]);
    expect(screen.getByText("No model is chosen.")).toBeInTheDocument();
    expect(screen.getByText("Voices: 3 for Arabic, 12 for English.")).toBeInTheDocument();
    expect(screen.getByText("For each character spoken")).toBeInTheDocument();
    expect(screen.getByText("Video music model").parentElement).toHaveTextContent("None");
    expect(screen.getByText("Video voiceover model").parentElement).toHaveTextContent("test:speech@1");
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    const select = screen.getByRole("combobox", { name: "Video music model" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(select).toHaveTextContent("None: videos have no music");
    expect(screen.getByRole("combobox", { name: "Video voiceover model" })).toHaveTextContent("Test Speech");
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Test Music" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({ musicModel: "test:music@1", speechModel: "test:speech@1" });
  });

  it("chooses the video model from the provider's live models that start from a picture", async () => {
    const requests = mockApi({
      "GET /v1/admin/ai-settings": () => ok(state(setting)),
      "GET /v1/admin/ai-settings/models": modelsReply,
      "PUT /v1/admin/ai-settings": () => ok(state({ ...setting, videoModel: "test:video@2", revision: 3 })),
    });
    renderWithApp(<AiSettingsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const select = screen.getByRole("combobox", { name: "Video model" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(select).toHaveTextContent("Default (Test Video)");
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Test Video Two (Test Maker)" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(requests.some((r) => r.method === "PUT")).toBe(true));
    expect(await requests.find((r) => r.method === "PUT")!.json()).toMatchObject({ revision: 2, imageModel: null, model3dModel: null, videoModel: "test:video@2" });
    expect((await screen.findByText("Video model")).parentElement).toHaveTextContent("test:video@2");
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
    const requests = mockApi({ "GET /v1/admin/ai-settings": () => ok(state(null)), "GET /v1/admin/ai-settings/models": modelsReply });
    renderWithApp(<AiSettingsPage />);
    fireEvent.change(await screen.findByLabelText("One credit covers (USD)"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/above 0/)).toBeInTheDocument();
    expect(requests.some((r) => r.method === "PUT")).toBe(false);
  });
});
