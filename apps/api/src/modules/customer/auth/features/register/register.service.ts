import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { PasswordHasher } from "@/common/security/password";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { CustomerAuthEvent, DashboardLinks, EmailQuota, newToken, normalizeEmail, readPersonPhone, SignupGate, VERIFY_TOKEN_MS } from "@/modules/core/auth/auth.module";
import type { EmailOnlyDto, RegisterDto } from "./register.dto";

/** Sign-up and "send the link again". Both answer the same whatever the email, so they reveal nothing. */
@Injectable()
export class RegisterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly gate: SignupGate,
    private readonly notifications: Notifications,
    private readonly quota: EmailQuota,
    private readonly links: DashboardLinks,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RegisterService.name);
  }

  /** `country` is the request's CF-IPCountry header: checked by the gate, never kept. */
  async register(body: RegisterDto, country: string | undefined): Promise<void> {
    await this.gate.assertOpenFrom(country);
    // Before the email is looked up, so a wrong number answers the same whatever the email.
    const phone = readPersonPhone(body.phone);
    const email = normalizeEmail(body.email);
    // Hash first in both cases, so a taken email takes as long as a new one.
    const passwordHash = await this.passwords.hash(body.password);
    const now = this.clock.now();

    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true, name: true, locale: true } });
    if (existing) {
      if (await this.quota.take("notice", email)) {
        await this.notifications.send(
          {
            template: "signup_attempt_existing",
            to: email,
            locale: existing.locale,
            params: { name: existing.name, signInLink: this.links.signIn(), resetLink: this.links.forgotPassword() },
          },
          `signup-existing-${existing.id}-${now.getTime()}`,
        );
      }
      this.logger.info({ event: CustomerAuthEvent.signupRequested, existingUserId: existing.id }, "Sign-up for an email that has a user");
      return;
    }

    const { token, hash } = newToken();
    const pending = await this.prisma.pendingSignup.create({
      data: {
        email,
        name: body.name.trim(),
        phone,
        passwordHash,
        locale: body.locale,
        businessName: body.businessName.trim(),
        planPackageKey: body.plan?.packageKey ?? null,
        planPeriod: body.plan?.period ?? null,
        planWorkspaces: body.plan?.workspaces ?? null,
        planWebsites: body.plan?.websites ?? null,
        planCreditBlocks: body.plan?.creditBlocks ?? null,
        tokenHash: hash,
        expiresAt: new Date(now.getTime() + VERIFY_TOKEN_MS),
        createdAt: now,
      },
    });
    if (await this.quota.take("verify", email)) await this.sendVerification(pending.id, email, body.name.trim(), body.locale, token, hash);
    this.logger.info({ event: CustomerAuthEvent.signupRequested, pendingSignupId: pending.id }, "Sign-up requested");
    await this.counters.add("signups_requested");
  }

  /** A new link for the latest pending sign-up of this email; the old link stops working. */
  async resend(body: EmailOnlyDto): Promise<void> {
    const email = normalizeEmail(body.email);
    const now = this.clock.now();
    const pending = await this.prisma.pendingSignup.findFirst({ where: { email, expiresAt: { gt: now } }, orderBy: { createdAt: "desc" } });
    if (!pending || !(await this.quota.take("verify", email))) return;

    const { token, hash } = newToken();
    await this.prisma.pendingSignup.update({ where: { id: pending.id }, data: { tokenHash: hash, expiresAt: new Date(now.getTime() + VERIFY_TOKEN_MS) } });
    await this.sendVerification(pending.id, email, pending.name, pending.locale, token, hash);
  }

  private sendVerification(pendingId: string, to: string, name: string, locale: RegisterDto["locale"], token: string, hash: string): Promise<void> {
    return this.notifications.send(
      { template: "verify_email", to, locale, params: { name, link: this.links.verifyEmail(token) } },
      `verify-${pendingId}-${hash.slice(0, 16)}`,
    );
  }
}
