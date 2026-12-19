import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, renderWithApp } from "@/test/render";
import { QUESTIONS, SECTIONS } from "./recover-account.schema";
import { RecoverAccountPage } from "./recover-account.page";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

const sectionNamed = (name: string) => screen.getByRole("region", { name });

function fillYou() {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Test Owner" } });
  fireEvent.change(screen.getByLabelText("A new email we can reach you at"), {
    target: { value: "new-owner@example.test" },
  });
}

/** Opens each question section in turn and answers "I don't remember" to all but the first. */
async function answerAll() {
  for (const section of SECTIONS.slice(1)) {
    const title = {
      business: "Your business",
      workspaces: "Workspaces",
      team: "Your team",
      billing: "Billing",
      recent: "Recent activity",
    }[section.id as string]!;
    fireEvent.click(within(sectionNamed(title)).getByRole("button", { name: "Edit" }));
    const region = sectionNamed(title);
    const boxes = within(region).getAllByRole("checkbox", { name: "I don't remember" });
    const texts = within(region).getAllByRole("textbox");
    if (section.id === "business")
      fireEvent.change(texts[0]!, { target: { value: "Test Business 1" } });
    boxes.forEach((box, index) => {
      if (!(section.id === "business" && index === 0)) fireEvent.click(box);
    });
    fireEvent.click(within(region).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(within(sectionNamed(title)).getByRole("button", { name: "Edit" })).toBeInTheDocument(),
    );
  }
}

describe("RecoverAccountPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("opens one section at a time; Done checks it, and an unanswered question blocks it", async () => {
    mockApi({});
    renderWithApp(<RecoverAccountPage />);
    expect(
      within(sectionNamed("Your business")).getByRole("button", { name: "Edit" }),
    ).toBeDisabled();
    fireEvent.click(within(sectionNamed("You")).getByRole("button", { name: "Done" }));
    expect(await screen.findAllByText("Fill this in.")).not.toHaveLength(0);
    fillYou();
    fireEvent.click(within(sectionNamed("You")).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(within(sectionNamed("You")).getByText("2 of 2 answered")).toBeInTheDocument(),
    );

    fireEvent.click(within(sectionNamed("Workspaces")).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(sectionNamed("Workspaces")).getByRole("button", { name: "Done" }));
    expect(await within(sectionNamed("Workspaces")).findAllByText("Fill this in.")).toHaveLength(3);
  });

  it("Cancel puts a section back as it was", async () => {
    mockApi({});
    renderWithApp(<RecoverAccountPage />);
    fillYou();
    fireEvent.click(within(sectionNamed("You")).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(within(sectionNamed("You")).getByRole("button", { name: "Edit" })).toBeInTheDocument(),
    );
    fireEvent.click(within(sectionNamed("Your team")).getByRole("button", { name: "Edit" }));
    fireEvent.change(within(sectionNamed("Your team")).getAllByRole("textbox")[0]!, {
      target: { value: "3" },
    });
    fireEvent.click(within(sectionNamed("Your team")).getByRole("button", { name: "Cancel" }));
    expect(within(sectionNamed("Your team")).getByText("0 of 4 answered")).toBeInTheDocument();
  });

  it('sends every answer, "I don\'t remember" as null, and the old email as null when empty', async () => {
    const requests = mockApi({ "POST /v1/auth/account-recovery": () => ({ status: 204 }) });
    renderWithApp(<RecoverAccountPage />);
    fillYou();
    fireEvent.click(within(sectionNamed("You")).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(within(sectionNamed("You")).getByRole("button", { name: "Edit" })).toBeInTheDocument(),
    );
    await answerAll();
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "We sent a link to new-owner@example.test.",
    );
    const body = await requests.find((r) => r.method === "POST")!.json();
    expect(body).toMatchObject({
      name: "Test Owner",
      newEmail: "new-owner@example.test",
      oldEmail: null,
      locale: "en",
    });
    expect(Object.keys(body.answers)).toEqual(QUESTIONS);
    expect(body.answers.businessName).toBe("Test Business 1");
    expect(body.answers.lastInvoice).toBeNull();
  });

  it("opens the first section with an error when sending, and shows the API's refusal", async () => {
    mockApi({ "POST /v1/auth/account-recovery": () => apiError(403, "recovery_closed") });
    renderWithApp(<RecoverAccountPage />);
    fillYou();
    fireEvent.click(within(sectionNamed("You")).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send request" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(
      await within(sectionNamed("Your business")).findAllByText("Fill this in."),
    ).not.toHaveLength(0);

    fireEvent.click(within(sectionNamed("Your business")).getByRole("button", { name: "Cancel" }));
    await answerAll();
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("works in Arabic", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({});
    renderWithApp(<RecoverAccountPage />);
    expect(screen.getByRole("heading", { name: "استعد حسابك" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إرسال الطلب" })).toBeInTheDocument();
  });
});
