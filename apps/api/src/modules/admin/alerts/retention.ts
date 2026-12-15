/** Retention rules of staff alerts (data-retention.md): an alert is deleted 12 months after it was raised. */
import { age, moduleRules } from "@/infra/retention/retention-rule";

export const alertsRules = moduleRules("alerts", [
  age({ id: "alerts.staff_alerts", model: "StaffAlert", personalData: false, field: "raisedAt", days: 365, description: "A staff alert (numbers and codes only) is deleted 12 months after it was raised." }),
]);
