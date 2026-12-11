import { LOCALE_STORAGE_KEY } from "@orvia/i18n";
import { useQuery } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useT } from "@/lib/i18n";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import { FLAG_LABELS, flagListQuery } from "../../shared/flags-query";
import { SetFlagSwitch } from "./set-flag.switch";

const signup = { key: "customer_signup" as const, enabled: false, updatedAt: null, updatedById: null };

/** A reply the test releases when it chooses, to look at the screen while the call is on its way. */
function held<T>() {
  let release!: (reply: T) => void;
  const reply = new Promise<T>((resolve) => (release = resolve));
  return { reply, release };
}

/** The list as the page holds it: what the cache has, with a switch on each row. */
function List() {
  const { t } = useT();
  const { data = [] } = useQuery(flagListQuery);
  return (
    <table>
      <tbody>
        {data.map((flag) => (
          <tr key={flag.key}>
            <td>{t(FLAG_LABELS[flag.key].name)}</td>
            <td>{flag.updatedAt ?? "Never"}</td>
            <td>
              <SetFlagSwitch flag={flag} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const renderPage = () => renderWithApp(<List />);
const row = () => screen.getByText("Customer sign-up").closest("tr")!;

describe("SetFlagSwitch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("switches a flag on before the API answers, and sends the change", async () => {
    let saved = signup;
    const put = held<ReturnType<typeof ok>>();
    const requests = mockApi({
      "GET /v1/admin/flags": () => ok([saved]),
      "PUT /v1/admin/flags/customer_signup": async () => {
        const reply = await put.reply;
        saved = { ...signup, enabled: true };
        return reply;
      },
    });
    renderPage();
    await screen.findByText("Customer sign-up");
    expect(within(row()).getByText("Never")).toBeInTheDocument();

    fireEvent.click(within(row()).getByRole("switch", { name: "Customer sign-up on" }));
    expect(await within(row()).findByText("On")).toBeInTheDocument();

    put.release(ok({ ...signup, enabled: true }));
    await vi.waitFor(() => expect(requests.some((request) => request.method === "PUT")).toBe(true));
    const sent = requests.find((request) => request.method === "PUT")!;
    expect(await sent.json()).toEqual({ enabled: true });
  });

  it("goes back and says why when the API refuses", async () => {
    const put = held<ReturnType<typeof apiError>>();
    mockApi({
      "GET /v1/admin/flags": () => ok([signup]),
      "PUT /v1/admin/flags/customer_signup": () => put.reply,
    });
    renderPage();
    await screen.findByText("Customer sign-up");

    fireEvent.click(within(row()).getByRole("switch"));
    expect(await within(row()).findByText("On")).toBeInTheDocument();

    put.release(apiError(403, "forbidden"));
    expect(await within(row()).findByRole("alert")).toBeInTheDocument();
    expect(within(row()).getByText("Off")).toBeInTheDocument();
    expect(within(row()).getByRole("switch")).toHaveAttribute("aria-checked", "false");
  });

  it("works in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ "GET /v1/admin/flags": () => ok([{ ...signup, enabled: true }]) });
    renderPage();

    expect(await screen.findByText("تسجيل العملاء")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "تفعيل تسجيل العملاء" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("مفعّلة")).toBeInTheDocument();
  });
});
