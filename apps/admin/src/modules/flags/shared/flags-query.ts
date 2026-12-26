/**
 * The flag list's read, and the name and description of each flag. A new flag in the API fails the
 * typecheck here until it has text.
 */
import { queryOptions } from "@tanstack/react-query";
import { type FlagKey, listFlags } from "./flags.service";

export type { Flag, FlagKey } from "./flags.service";

export const flagListQuery = queryOptions({
  queryKey: ["flags", "list"],
  queryFn: ({ signal }) => listFlags(signal),
});

/** Name and description of each flag. A new flag in the API fails the typecheck here until it has text. */
export const FLAG_LABELS: Record<FlagKey, { name: string; description: string }> = {
  customer_signup: { name: "Customer sign-up", description: "New customers can create an account. Off: sign-up is closed; people already signed up keep signing in." },
  customer_invites: { name: "Customer invites", description: "Account admins can invite people by email. Off: no new invites; invites already sent still work." },
  account_purge_paused: { name: "Pause account purge", description: "On: accounts past their 14 days are not deleted, and wait. Customers can still ask for and cancel deletions. Turn off to resume; waiting accounts are deleted on the next daily run." },
  account_recovery: { name: "Owner recovery", description: "Owners who lost their email can ask to recover their account. Off: new requests are refused; requests already sent can still be linked, approved or rejected." },
  add_ons: { name: "Add-ons", description: "Account owners can buy extra people, workspaces and AI credit packs. Off: nothing new can be bought; add-ons already bought keep counting." },
  ai_chat: { name: "Chat", description: "The workspace chat writes replies. Off: no new messages or replies (the AI kill switch); conversations stay readable." },
  ai_feedback: { name: "Output feedback", description: "People can rate and report what their team writes. Off: the rating buttons are hidden and new feedback is refused; what was given stays on the AI feedback page." },
  workspace_brief: { name: "Workspace preparation", description: "Owners and admins prepare a workspace: its brief, and the shortcut that drafts it. Off: the preparation screen is hidden and its changes are refused; briefs already saved stay and are still used." },
  brand_assets: { name: "Brand assets and files", description: "Owners and admins add and delete a workspace's files: logos and photos. Off: uploads and deletes are refused; files already stored stay visible and are still used." },
  agents: { name: "The team's roles", description: "Every workspace has the team's roles, and roles are given work. Off: the team page is hidden and its routes are refused (the kill switch)." },
  storefront: { name: "Stores in public", description: "Off: no store can be published, and every published store shows the unavailable page (the kill switch for all stores). Building, previews and the dashboard go on. Keep it off until the terms that say what may not be sold are in place." },
  store_messages: { name: "Store messages", description: "Shoppers can write to a store from its contact page, and the store reads them in the dashboard. Off: the form takes nothing and the Messages page is closed. Messages kept stay." },
  onboarding: { name: "Onboarding", description: "A new account is set up before it is used: the owner meets the team, fills the brief, gives the brand and chooses the store address, then lands on the Team chat. Off: nobody is held to the steps, and accounts that had not finished open as usual. Nothing is lost." },
  custom_designs: { name: "Custom designs", description: "Store owners ask Orvistra's designers for a design of their own (a private template), paid or with a free design. Off: no new request is sent; requests already sent go on, staff still work them, and designs already given stay." },
  support_chat: { name: "Support chat", description: "Users ask Orvistra for help from the dashboard's Help button, and support staff answer in the admin. Off: the Help button is hidden and nothing new is sent; staff still read what was said, and nothing is lost." },
  own_domains: { name: "Own domains", description: "Store owners can open their store at a domain they own. Off: none is connected or checked by a person. Domains already connected stay, and letting one go stays open." },
  site_pages: { name: "Custom pages", description: "Store owners make landing pages and extra pages of their own design. Off: none is made, changed or published, and no store shows one (the kill switch). Nothing is deleted: pages come back when it is on again." },
  store_payments: { name: "Paying a store online", description: "Store owners connect their own payment gateway and shoppers pay on the gateway's page; the money goes to the owner, never through Orvistra. Off: checkout offers cash only and connecting is closed (the kill switch). Payments already started still get their messages, and an unpaid order still ends after its hold." },
  social_publishing: { name: "Publishing to social channels", description: "Workspaces connect their Facebook, Instagram, TikTok and LinkedIn accounts, and posts go out at their time. Off: nothing is sent and connecting is closed (the kill switch); posts stay scheduled and connected accounts stay. A post already handed to the provider still gets its answer." },
  ai_video: { name: "Videos", description: "The team makes videos from pictures. Off: none is started (the kill switch for the video model, which costs far more than a picture); one already running finishes, and videos already made stay, play and go out in posts." },
  ai_media: { name: "Designs and 3D models", description: "The team makes pictures and 3D models. Off: none is started (the kill switch for the media models); one already running finishes, and files already made stay." },
  retention_paused: { name: "Pause data retention", description: "On: the daily retention run deletes and clears nothing, and each rule's run is recorded as paused. Dry runs still work. Turn off to resume; what waited is handled on the next daily run." },
  sites: { name: "Workspace websites", description: "Owners pay for a workspace's website and switch it on. Off: no website slot is sold and none is switched on, and the dashboard hides the website line. Slots already paid keep counting and renewing." },
  customer_subscriptions: { name: "New subscriptions", description: "Account owners can subscribe to a package and pay. Off: new subscriptions are refused; existing ones keep renewing, and owners can still cancel, resume and ask for refunds." },
};
