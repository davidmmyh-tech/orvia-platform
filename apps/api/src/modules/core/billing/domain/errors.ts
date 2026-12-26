/** The refusals of billing, each with its `errorCode`. */
import { HttpStatus } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";

/** The flag `customer_subscriptions` is off: no new subscriptions; existing ones keep renewing. */
export const subscriptionsClosed = () => new AppException(ErrorCode.subscriptions_closed, HttpStatus.FORBIDDEN, "New subscriptions are off (flag customer_subscriptions)");

/** The account already has a live subscription (pending_payment, active or past_due). */
export const subscriptionExists = () => new AppException(ErrorCode.subscription_exists, HttpStatus.CONFLICT, "The account already has a live subscription");

/** The subscription is not in a state this action works from. */
export const subscriptionStateInvalid = (message = "Not allowed in the subscription's state") => new AppException(ErrorCode.subscription_state_invalid, HttpStatus.CONFLICT, message);

/** The package is not active, or does not sell that period. */
export const packageUnavailable = () => new AppException(ErrorCode.package_unavailable, HttpStatus.CONFLICT, "Package or period not offered");


export const paymentFailed = () => new AppException(ErrorCode.payment_failed, HttpStatus.PAYMENT_REQUIRED, "Payment failed");

/** The payments provider is disabled, or down. */
export const paymentsUnavailable = () => new AppException(ErrorCode.payments_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "Payments unavailable");

export const refundRequestOpen = () => new AppException(ErrorCode.refund_request_open, HttpStatus.CONFLICT, "A refund request for this payment is open");

export const refundTooLarge = () => new AppException(ErrorCode.refund_too_large, HttpStatus.CONFLICT, "More than is left to refund");

/** The flag `add_ons` is off: nothing can be bought; add-ons bought keep counting. */
export const addOnsClosed = () => new AppException(ErrorCode.add_ons_closed, HttpStatus.FORBIDDEN, "Add-ons are off (flag add_ons)");

/** Not sold to this account now: no price, no pack size, or the feature is unlimited for it. */
export const addOnUnavailable = (why: string) => new AppException(ErrorCode.add_on_unavailable, HttpStatus.CONFLICT, `Add-on not available: ${why}`);

/** Websites are off (flag `sites`): no website slot is sold and no website is switched on. */
export const sitesClosed = () => new AppException(ErrorCode.sites_closed, HttpStatus.FORBIDDEN, "Websites are off (flag sites)");

/** A renewing line cannot be bought now: no paying subscription, a renewal failing, the subscription set to end, no price, or nothing to add to (unlimited). */
export const lineUnavailable = (why: string) => new AppException(ErrorCode.line_unavailable, HttpStatus.CONFLICT, `Line not available: ${why}`);

/** A purchase of no slots at all. */
export const nothingToBuy = () => new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Ask for at least one workspace or website");

export const notFound = (what = "Not found") => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, what);

export const alreadyDecided = () => new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "Already decided");
