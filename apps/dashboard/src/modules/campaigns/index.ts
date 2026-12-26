/** Public surface of the campaigns module. Other code imports only from here. */
export { campaignsRoutes } from "./routes";
/** A workspace's campaigns, for a page that lets a person choose one. */
export { campaignsQuery } from "./shared/campaigns-queries";
/** One campaign, for a page that says where its work stands (its state is the API's answer). */
export { campaignQuery } from "./shared/campaigns-queries";
