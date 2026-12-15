/**
 * A staff alert as the admin reads it: its kind, with numbers and codes only; the admin has the text
 * for each kind (staff-alerts.md).
 */
import { ApiProperty } from "@nestjs/swagger";
import type { StaffAlert } from "@/generated/prisma/client";
import { STAFF_ALERT_KINDS, type StaffAlertKindName } from "@/infra/alerts/alerts.module";

export class StaffAlertDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: STAFF_ALERT_KINDS, enumName: "StaffAlertKind", description: "What happened. The admin has the text for each kind.", example: "ai_daily_cap_reached" }) kind: StaffAlertKindName;
  @ApiProperty({ type: Object, additionalProperties: true, description: "The alert's numbers and codes, by kind: amounts in millionths of a US dollar (`spentMicroUsd`, `capMicroUsd`, `balanceMicroUsd`, `thresholdMicroUsd`), `day`, `provider`, `errorCode`. Never text a person wrote.", example: { day: "2026-12-13", spentMicroUsd: 20_400_000, capMicroUsd: 20_000_000 } })
  detail: Record<string, number | string | null>;
  @ApiProperty({ type: String, format: "date-time" }) raisedAt: string;
  @ApiProperty({ description: "Whether the email to `ALERT_EMAIL` went out. False also when no address is set.", example: true }) emailed: boolean;
}

export class StaffAlertListDto {
  @ApiProperty({ type: [StaffAlertDto], description: "Alerts not dismissed yet, newest first; at most 50." }) alerts: StaffAlertDto[];
}

export const toAlert = (row: StaffAlert): StaffAlertDto => ({
  id: row.id,
  kind: row.kind as StaffAlertKindName,
  detail: (row.detail ?? {}) as Record<string, number | string | null>,
  raisedAt: row.raisedAt.toISOString(),
  emailed: row.emailedAt !== null,
});
