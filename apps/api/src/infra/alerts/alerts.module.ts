import { Global, Module } from "@nestjs/common";
import { StaffAlerts } from "./staff-alerts";

export { STAFF_ALERT_KINDS, type NewStaffAlert, type StaffAlertKindName, StaffAlerts } from "./staff-alerts";
export { AlertEvent } from "./alerts.events";

/** Raises staff alerts, for every module. Listing and dismissing them is the admin alerts module's job. */
@Global()
@Module({ providers: [StaffAlerts], exports: [StaffAlerts] })
export class StaffAlertsModule {}
