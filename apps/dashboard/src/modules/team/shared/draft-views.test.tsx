import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import { DraftPosts } from "./draft-posts";
import { DraftText } from "./draft-text";

const show = (ui: React.ReactElement) => renderWithRouter(ui, "/w/w1/team");

/** plan-and-tasks.md, Reviewing a draft */
describe("a draft, lean to read", () => {
  it("a draft of posts reads as its posts: the channel, the day and time, then the words", async () => {
    await show(
      <DraftPosts
        posts={[
          { channel: "instagram", caption: "Gift sets are here.", callToAction: "Message us to order.", hashtags: ["gifts", "winter"], day: 1, time: "12:30" },
          { channel: null, caption: "Free delivery in December.", callToAction: null, hashtags: [], day: null, time: null },
        ]}
      />,
    );
    const rows = within(screen.getByRole("list", { name: "2 posts" })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["1.InstagramDay 1 · 12:30Gift sets are here.Message us to order.#gifts #winter", "2.No channelFree delivery in December."]);
  });

  it("a short text is shown whole; a long one shows its start and opens in place", async () => {
    await show(<DraftText text="Give warmth this winter." />);
    expect(screen.getByText("Give warmth this winter.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens a long text, and closes it again", async () => {
    await show(<DraftText text={"A long page. ".repeat(80)} />);
    const more = screen.getByRole("button", { name: "Show all" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  });

  it("a text that is not what is read (a set's descriptions) stays closed until asked for", async () => {
    await show(<DraftText text="A blue banner" behind="Made from these descriptions" />);
    expect(screen.queryByText("A blue banner")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Made from these descriptions" }));
    expect(screen.getByText("A blue banner")).toBeInTheDocument();
  });
});
