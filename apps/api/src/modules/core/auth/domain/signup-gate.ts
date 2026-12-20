import { HttpStatus, Injectable } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { signupCountryAllowed } from "./signup-country";

/**
 * The kill switch: with `customer_signup` off, sign-up and verification answer signup_closed. And
 * the market: a new account starts only from Egypt (plan 14); joining one by invite is not a sign-up.
 */
@Injectable()
export class SignupGate {
  constructor(
    private readonly flags: FeatureFlags,
    private readonly config: AppConfig,
  ) {}

  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("customer_signup"))) {
      throw new AppException(ErrorCode.signup_closed, HttpStatus.FORBIDDEN, "Sign-up is closed");
    }
  }

  /** Open, and from Egypt: `country` is the request's CF-IPCountry header (signup-country.ts). */
  async assertOpenFrom(country: string | undefined): Promise<void> {
    await this.assertOpen();
    if (!signupCountryAllowed(country, this.config.get("SIGNUP_DEV_COUNTRY"))) {
      throw new AppException(ErrorCode.signup_country_not_allowed, HttpStatus.FORBIDDEN, "Sign-up is open in Egypt only");
    }
  }
}
