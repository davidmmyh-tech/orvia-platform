import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { campaignsQuery } from "@/modules/campaigns";
import { storeLinksQuery } from "../../shared/channels-queries";
import type { Channel } from "../../shared/channels.service";

/** The store links' data: the campaign picked, its links, and what became of the last copy. No markup. */
export function useStoreLinks(workspaceId: string) {
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ channel: Channel; ok: boolean } | null>(null);
  const links = useQuery(storeLinksQuery(workspaceId, campaignId));
  const campaigns = useQuery(campaignsQuery(workspaceId));
  return {
    links,
    campaigns,
    campaignId,
    pick: (id: string | null) => {
      setCopied(null);
      setCampaignId(id);
    },
    copied,
    copy: async (channel: Channel, url: string) => {
      try {
        await navigator.clipboard.writeText(url);
        setCopied({ channel, ok: true });
      } catch {
        // No clipboard here (an old browser, a page that is not secure): the person copies the address themselves.
        setCopied({ channel, ok: false });
      }
    },
  };
}
