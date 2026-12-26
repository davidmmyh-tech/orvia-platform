import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { useVoice } from "./use-voice";
import { VoiceButton } from "./voice-button";
import { withSpoken } from "./voice-rules";

const letGo = vi.fn();
class FakeRecorder {
  static isTypeSupported = () => true;
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["sound"]) });
    this.onstop?.();
  }
}

function Box() {
  const [text, setText] = useState("Please");
  const voice = useVoice("w1", (spoken) => setText((written) => withSpoken(written, spoken)));
  return (
    <>
      <p data-testid="text">{text}</p>
      <VoiceButton voice={voice} disabled={false} />
      {voice.error && <p role="alert">{voice.error}</p>}
    </>
  );
}

describe("VoiceButton", () => {
  const ask = vi.fn();
  beforeEach(() => {
    letGo.mockClear();
    ask.mockReset().mockResolvedValue({ getTracks: () => [{ stop: letGo }] });
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: ask } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("records, writes it down after what is typed, and lets the microphone go", async () => {
    const requests = mockApi({ "POST /v1/workspaces/w1/chat/voice": () => ok({ text: "make three posts", credits: 1 }) });
    renderWithApp(<Box />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your message" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Recording");
    fireEvent.click(screen.getByRole("button", { name: "Done speaking" }));
    await waitFor(() => expect(screen.getByTestId("text")).toHaveTextContent("Please make three posts"));
    expect(letGo).toHaveBeenCalled();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(1);
  });

  it("shows the voice's level, and says when nothing is heard", async () => {
    let height = 60;
    const closed = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "running";
        resume = () => Promise.resolve();
        close = closed;
        createMediaStreamSource = () => ({ connect: () => undefined, disconnect: () => undefined });
        createAnalyser = () => ({ fftSize: 0, getByteTimeDomainData: (samples: Uint8Array) => samples.forEach((_, n) => (samples[n] = 128 + (n % 2 ? height : -height))) });
      },
    );
    mockApi({});
    renderWithApp(<Box />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your message" }));
    const bars = await screen.findByTestId("voice-level");
    await waitFor(() => expect((bars.lastElementChild as HTMLElement).style.transform).toBe("scaleY(1)"));
    height = 0;
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("We can't hear you"), { timeout: 4_500 });
    height = 60;
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Recording"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel the recording" }));
    await waitFor(() => expect(closed).toHaveBeenCalled());
  }, 10_000);

  it("cancelled, sends nothing", async () => {
    const requests = mockApi({});
    renderWithApp(<Box />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your message" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel the recording" }));
    expect(await screen.findByRole("button", { name: "Speak your message" })).toBeEnabled();
    expect(letGo).toHaveBeenCalled();
    expect(requests.filter((request) => request.method === "POST")).toHaveLength(0);
  });

  it("says when the microphone is blocked, and what the API refused", async () => {
    ask.mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
    mockApi({ "POST /v1/workspaces/w1/chat/voice": () => apiError(422, "voice_not_heard") });
    renderWithApp(<Box />);
    fireEvent.click(screen.getByRole("button", { name: "Speak your message" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("chat.voice.blocked");
    fireEvent.click(screen.getByRole("button", { name: "Speak your message" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done speaking" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("voice_not_heard"));
    await act(async () => undefined);
  });
});
