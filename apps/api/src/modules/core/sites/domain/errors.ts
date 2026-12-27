import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { HostnameRefusal } from "./own-domain-rules";
import type { SlugProblem } from "./slug-rules";
import type { PublishRefusal } from "./store-state-rules";

/** The refusals of a store's own routes, each with its `errorCode` (docs/features/sites/store.md). */
export const sitesClosed = () => new AppException(ErrorCode.sites_closed, HttpStatus.FORBIDDEN, "Websites are off (flag sites)");
export const storeNotFound = () => new AppException(ErrorCode.store_not_found, HttpStatus.NOT_FOUND, "Store not found");
/** Publishing refused, with the first thing in the way as its `errorCode`. */
export const publishRefused = (refusal: PublishRefusal) => new AppException(ErrorCode[refusal], refusal === "store_not_set_up" ? HttpStatus.CONFLICT : HttpStatus.FORBIDDEN, `The store cannot be published: ${refusal}`);
export const reportNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Report not found");
/** A change to a site's settings that the template's schema (or the workspace's files) refuses: each setting by its path. */
export const settingsRefused = (problems: ReadonlyArray<{ path: string; rule: string }>) =>
  new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", problems.map(({ path, rule }) => ({ field: path, rule })));
export const siteOutOfDate = () => new AppException(ErrorCode.site_out_of_date, HttpStatus.CONFLICT, "The editor shows another template or version than the store's");
/** The fill action (docs/features/sites/fill.md). */
export const proposalOpen = () => new AppException(ErrorCode.site_proposal_open, HttpStatus.CONFLICT, "A proposal for this store's site waits to be approved or discarded");
export const noSuchProposal = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No open proposal with this id");
export const fillRunning = () => new AppException(ErrorCode.site_fill_running, HttpStatus.CONFLICT, "A fill of this store's site is already running");
/** Adapting texts from a template the store has none saved in, or from the one it uses. */
export const nothingToAdapt = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "from", rule: "nothing_to_adapt" }]);
export const photosNotFound = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Not pictures of this workspace", [{ field: "videoPhotos", rule: "exists" }]);
export const nothingToFill = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "group", rule: "nothing_to_fill" }]);
/** A template the store may not choose: a private one made for another account (sites/custom-designs.md). */
export const notChoosable = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "template", rule: "not_choosable" }]);
/** A grant for a key that is no private template: a public one needs none, and an unreleased one cannot be looked at. */
export const notPrivate = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "template", rule: "not_private" }]);
export const storeNotSetUp = () => new AppException(ErrorCode.store_not_set_up, HttpStatus.CONFLICT, "The store is not set up");
export const previewUnavailable = () => new AppException(ErrorCode.preview_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "STORES_PREVIEW_URL is not set");
export const slugTaken = () => new AppException(ErrorCode.slug_taken, HttpStatus.CONFLICT, "Another store has this address, or it is held for one");
export const slugRefused = (problem: SlugProblem) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "slug", rule: problem }]);
export const defaultLanguageRefused = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "defaultLanguage", rule: "one_of_languages" }]);
/** A store at its merchant's own domain (docs/features/sites/own-domains.md). */
export const domainsClosed = () => new AppException(ErrorCode.own_domains_closed, HttpStatus.FORBIDDEN, "Own domains are off (flag own_domains, or no service for them)");
export const domainNotInPlan = () => new AppException(ErrorCode.own_domain_not_in_plan, HttpStatus.FORBIDDEN, "The plan does not include a store's own domain");
export const domainTaken = () => new AppException(ErrorCode.own_domain_taken, HttpStatus.CONFLICT, "Another store has proved this domain");
export const domainNotFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "The store has no own domain");
export const domainRefused = (rule: HostnameRefusal) => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "hostname", rule }]);
export const domainCheckFailed = () => new AppException(ErrorCode.own_domain_check_failed, HttpStatus.SERVICE_UNAVAILABLE, "The domain could not be looked at");
