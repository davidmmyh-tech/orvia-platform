/** The skills page in each of its states (docs/features/skills.md). */
import { LOCALE_STORAGE_KEY } from "@orvistra/i18n";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, mockApi, ok, renderWithApp } from "@/test/render";
import type { Skill, Skills } from "../../shared/skills.service";
import { SkillsPage } from "./skills.page";

const BASE = "/v1/workspaces/w1/team/skills";
const short: Skill = { id: "s1", name: "Short posts", text: "Posts are two lines at most.", roles: ["social", "web"], enabled: true, updatedAt: "2027-01-05T09:00:00.000Z" };
const warm: Skill = { id: "s2", name: "Warm words", text: "Write as a friend would.", roles: [], enabled: false, updatedAt: "2027-01-05T09:00:00.000Z" };
const list = (skills: Skill[], more: Partial<Skills> = {}): Skills => ({ skills, max: 10, forRoles: ["chat", "social", "designer", "video", "store", "web"], canEdit: true, ...more });
const show = () => renderWithApp(<SkillsPage workspaceId="w1" />);

describe("SkillsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows loading, then a failure with a way to try again", async () => {
    let fail = true;
    mockApi({ [`GET ${BASE}`]: () => (fail ? apiError(500, "internal_error") : ok(list([short]))) });
    show();
    expect(screen.getByText("Loading your skills…")).toBeInTheDocument();
    expect(await screen.findByText(/Your skills did not load\./, {}, { timeout: 5000 })).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Short posts")).toBeInTheDocument();
  });

  it("says there are none yet, with the way to add one and what a skill changes", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([])) });
    show();
    expect(await screen.findByText("No skills yet")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add a skill" })).toHaveLength(2);
    expect(screen.getByText(/It doesn't change how your team works/)).toBeInTheDocument();
  });

  it("lists each skill with who it is for and whether it is off, and switches one", async () => {
    let on = false;
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(list([short, { ...warm, enabled: on }])), [`PUT ${BASE}/s2`]: () => ((on = true), ok({ ...warm, enabled: true })) });
    show();
    const first = (await screen.findByText("Short posts")).closest("li")!;
    expect(within(first).getByText("For: Social manager and Web designer")).toBeInTheDocument();
    expect(within(first).getByText("Posts are two lines at most.")).toBeInTheDocument();
    const second = screen.getByText("Warm words").closest("li")!;
    expect(within(second).getByText("For: Everyone on the team")).toBeInTheDocument();
    expect(within(second).getByText("Off")).toBeInTheDocument();
    fireEvent.click(within(second).getByRole("switch", { name: "Use “Warm words”" }));
    await waitFor(() => expect(within(screen.getByText("Warm words").closest("li")!).queryByText("Off")).not.toBeInTheDocument());
    const sent = requests.find((request) => request.method === "PUT")!;
    expect(await sent.json()).toEqual({ name: "Warm words", text: "Write as a friend would.", roles: [], enabled: true });
  });

  it("says a switch that failed, and leaves the skill as it was", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([warm])), [`PUT ${BASE}/s2`]: () => apiError(404, "skill_not_found") });
    show();
    fireEvent.click(await screen.findByRole("switch", { name: "Use “Warm words”" }));
    expect(await screen.findByText(/That skill was not changed\./)).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
  });

  it("lets a member read and change nothing", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([short], { canEdit: false })) });
    show();
    expect(await screen.findByText("Short posts")).toBeInTheDocument();
    expect(screen.getByText("The account's owner and admins add and change skills.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a skill" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Change “Short posts”" })).not.toBeInTheDocument();
  });

  it("refuses more when the workspace has as many as it keeps", async () => {
    mockApi({ [`GET ${BASE}`]: () => ok(list([short], { max: 1 })) });
    show();
    expect(await screen.findByText(/You have 1 skills, the most a workspace keeps/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a skill" })).toBeDisabled();
  });

  it("adds a skill for the roles ticked, after saying what is missing", async () => {
    let saved = false;
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(list(saved ? [short] : [])), [`POST ${BASE}`]: () => ((saved = true), ok(short, 201)) });
    show();
    fireEvent.click((await screen.findAllByRole("button", { name: "Add a skill" }))[0]!);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save skill" }));
    expect(await within(dialog).findAllByText("Fill this in.")).toHaveLength(2);
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: " Short posts " } });
    fireEvent.change(within(dialog).getByLabelText("The skill"), { target: { value: "Posts are two lines at most." } });
    expect(await within(dialog).findByText(/^28 of 1,?500 characters$/)).toBeInTheDocument();
    // For everyone until that is unticked; then a role is needed.
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Everyone on the team" }));
    expect(within(dialog).queryByRole("checkbox", { name: "Product designer" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save skill" }));
    expect(await within(dialog).findByText("Choose at least one role, or everyone.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Social manager" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Web designer" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save skill" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await requests.find((request) => request.method === "POST")!.json()).toEqual({ name: "Short posts", text: "Posts are two lines at most.", roles: ["social", "web"], enabled: true });
    expect(await screen.findByText("For: Social manager and Web designer")).toBeInTheDocument();
  });

  it("changes a skill from its own values and keeps its switch, and says when there is no room for another", async () => {
    const requests = mockApi({ [`GET ${BASE}`]: () => ok(list([warm])), [`PUT ${BASE}/s2`]: () => ok(warm), [`POST ${BASE}`]: () => apiError(409, "skills_full") });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change “Warm words”" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Warm words");
    expect(within(dialog).getByRole("checkbox", { name: "Everyone on the team" })).toBeChecked();
    fireEvent.change(within(dialog).getByLabelText("The skill"), { target: { value: "Write warmly." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save skill" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await requests.find((request) => request.method === "PUT")!.json()).toEqual({ name: "Warm words", text: "Write warmly.", roles: [], enabled: false });

    fireEvent.click(screen.getByRole("button", { name: "Add a skill" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "One more" } });
    fireEvent.change(within(dialog).getByLabelText("The skill"), { target: { value: "Anything." } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save skill" }));
    expect(await within(dialog).findByText("You have as many skills as a workspace keeps. Remove one, or add this to one you have.")).toBeInTheDocument();
  });

  it("removes a skill after a confirmation, and says when that failed", async () => {
    let fail = true;
    let gone = false;
    mockApi({ [`GET ${BASE}`]: () => ok(list(gone ? [] : [short])), [`DELETE ${BASE}/s1`]: () => (fail ? apiError(500, "internal_error") : ((gone = true), { status: 204 })) });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Remove “Short posts”" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Remove “Short posts”?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove skill" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    fail = false;
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove skill" }));
    expect(await screen.findByText("No skills yet")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("reads right in Arabic", async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "ar");
    mockApi({ [`GET ${BASE}`]: () => ok(list([warm])) });
    show();
    expect(await screen.findByRole("heading", { name: "مهاراتك" })).toBeInTheDocument();
    expect(await screen.findByText("لـ: كل الفريق")).toBeInTheDocument();
    expect(screen.getByText("مقفولة")).toBeInTheDocument();
  });
});
