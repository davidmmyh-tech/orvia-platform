import { keep, moduleRules, withParent } from "../../../infra/retention/retention-rule";

/** The landing's content and its publishing history: no customer data. */
export const contentRules = moduleRules("content", [
  keep({ id: "content.entries", model: "ContentEntry", personalData: false, description: "The landing's pages: the draft and what is published.", reason: "It is the landing site's content itself. Removing a row removes a page from the site.", reviewBy: "2027-12-01" }),
  withParent({ id: "content.versions", model: "ContentVersion", parent: "ContentEntry", personalData: false, description: "Every published version of a page stays as long as the page, so staff can roll back." }),
  keep({ id: "content.refreshes", model: "LandingRefresh", personalData: false, description: "The record of each time the landing was refreshed after a publish.", reason: "The history of when published content reached the site and whether it failed, used to investigate a page that did not update.", reviewBy: "2027-12-01" }),
]);
