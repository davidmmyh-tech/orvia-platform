import { Module } from "@nestjs/common";
import { Alerts } from "./domain/alerts";
import { DismissAlertController } from "./features/dismiss-alert/dismiss-alert.controller";
import { ListAlertsController } from "./features/list-alerts/list-alerts.controller";

export { alertsRules } from "./retention";

/** The admin's list of staff alerts (docs/features/staff-alerts.md). Raising one is infra/alerts, for every module. */
@Module({
  controllers: [ListAlertsController, DismissAlertController],
  providers: [Alerts],
})
export class AlertsModule {}
