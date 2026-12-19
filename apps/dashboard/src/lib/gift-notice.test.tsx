import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { mockApi, ok, renderWithRouter } from "@/test/render";
import { GiftNotice } from "./gift-notice";

const NOTICES = "GET /v1/accounts/a1/gift-notices";
const SEEN = "POST /v1/accounts/a1/gift-notices/seen";
const gift = (extra: object = {}) => ({ id: "g1", feature: "aiCredits", quantity: 1500, message: null, givenAt: "2026-01-05T09:00:00.000Z", ...extra });

describe("GiftNotice", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("stays out of the way when there is nothing new", async () => {
    const requests = mockApi({ [NOTICES]: () => ok({ gifts: [] }) });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tells of a gift with our team's note, and marks it seen when thanked", async () => {
    const requests = mockApi({ [NOTICES]: () => ok({ gifts: [gift({ message: "Thank you for your patience." })] }), [SEEN]: () => ({ status: 204 }) });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    const dialog = await screen.findByRole("dialog", { name: "A gift for your account" });
    expect(dialog).toHaveTextContent("We've added something to your account, on us.");
    expect(dialog).toHaveTextContent("AI credits: 1,500");
    expect(dialog).toHaveTextContent("They never expire, and are used after this month's credits.");
    expect(dialog).toHaveTextContent("A note from our team");
    expect(dialog).toHaveTextContent("Thank you for your patience.");
    expect(dialog).toHaveTextContent("It's yours to keep, on top of your plan.");

    fireEvent.click(screen.getByRole("button", { name: "Thank you" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
  });

  it("lists several gifts at once, each in its own words", async () => {
    mockApi({
      [NOTICES]: () => ok({ gifts: [gift(), gift({ id: "g2", feature: "storageMb", quantity: 500 }), gift({ id: "g3", feature: "users", quantity: 3 }), gift({ id: "g4", feature: "workspaces", quantity: 1 })] }),
      [SEEN]: () => ({ status: 204 }),
    });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    const dialog = await screen.findByRole("dialog", { name: "Gifts for your account" });
    for (const text of ["AI credits: 1,500", "Extra storage: 500 MB", "Room for more people: 3", "More workspaces: 1"]) expect(dialog).toHaveTextContent(text);
    expect(dialog).not.toHaveTextContent("A note from our team");
  });

  it("marks it seen however it is closed, and opens the plan from its link", async () => {
    const requests = mockApi({ [NOTICES]: () => ok({ gifts: [gift()] }), [SEEN]: () => ({ status: 204 }) });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    fireEvent.click(await screen.findByRole("link", { name: "See your plan" }));
    expect(await screen.findByText("page: /accounts/a1/billing")).toBeInTheDocument();
    await waitFor(() => expect(requests.filter((request) => request.method === "POST")).toHaveLength(1));
  });

  it("closes with the close button too", async () => {
    const requests = mockApi({ [NOTICES]: () => ok({ gifts: [gift()] }), [SEEN]: () => ({ status: 204 }) });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(requests.some((request) => request.method === "POST")).toBe(true));
  });

  it("speaks Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [NOTICES]: () => ok({ gifts: [gift({ feature: "workspaces", quantity: 2, message: "شكرًا لصبركم." })] }), [SEEN]: () => ({ status: 204 }) });
    await renderWithRouter(<GiftNotice accountId="a1" />);
    const dialog = await screen.findByRole("dialog", { name: "هدية لحسابك" });
    expect(dialog).toHaveTextContent("مساحات عمل إضافية: 2");
    expect(dialog).toHaveTextContent("ملاحظة من فريقنا");
    expect(screen.getByRole("button", { name: "شكرًا" })).toBeInTheDocument();
  });
});
