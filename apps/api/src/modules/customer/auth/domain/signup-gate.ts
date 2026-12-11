import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { FeatureFlags } from "../../../admin/flags/flags.module";

/** The kill switch: with `customer_signup` off, sign-up and verification answer signup_closed. */
@Injectable()
export class SignupGate {
  constructor(private readonly flags: FeatureFlags) {}

  async assertOpen(): Promise<void> {
    if (!(await this.flags.isEnabled("customer_signup"))) {
      throw new AppException(ErrorCode.signup_closed, HttpStatus.FORBIDDEN, "Sign-up is closed");
    }
  }
}
