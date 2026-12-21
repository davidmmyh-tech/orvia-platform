import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/test/render";
import type { MerchantOrder } from "../../shared/orders.service";
import { OrderSourceCard } from "./order-source.card";

type Source = NonNullable<MerchantOrder["source"]>;
const link: Source = { kind: "link", channel: "facebook", campaignId: "c1", campaignTitle: "Winter launch", postId: "p1" };
const show = (source: Source) => renderWithRouter(<OrderSourceCard workspaceId="w1" source={source} />, "/w/w1/orders/o1");

describe("OrderSourceCard", () => {
  it("names the post's channel and links to its campaign", async () => {
    await show(link);
    expect(screen.getByText("Your Facebook post")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Winter launch" })).toHaveAttribute("href", "/w/w1/campaigns/c1");
    expect(screen.queryByText("Which post is not known.")).not.toBeInTheDocument();
  });

  it("says the post is not known for a copied link, and keeps a deleted campaign's name", async () => {
    await show({ ...link, channel: "instagram", campaignId: null, postId: null });
    expect(screen.getByText("Your Instagram link")).toBeInTheDocument();
    expect(screen.getByText("Which post is not known.")).toBeInTheDocument();
    expect(screen.getByText("Winter launch")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("says a typed order's source is the merchant's word", async () => {
    await show({ ...link, kind: "typed", channel: null, postId: null });
    expect(screen.getByText("As you typed it in.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Winter launch" })).toBeInTheDocument();
    expect(screen.queryByText("Which post is not known.")).not.toBeInTheDocument();
  });

  it.each([["search", "A search engine"], ["direct", /^Direct:/]] as const)("says %s", async (kind, words) => {
    await show({ kind, channel: null, campaignId: null, campaignTitle: null, postId: null });
    expect(screen.getByText(words)).toBeInTheDocument();
  });
});
