import { defineMessages } from "@orvia/i18n";

/** Monitoring module strings (`monitoring.*`). Arabic copy needs native review before launch. */
export const monitoringMessages = defineMessages("monitoring", {
  en: {
    "apiHealth.title": "API health",
    "apiHealth.ok": "All services are up",
    "apiHealth.down": "At least one service is down",
    "apiHealth.unreachable": "The API cannot be reached",
    "apiHealth.service.database": "Database",
    "apiHealth.service.redis": "Redis",
    "status.up": "Up",
    "status.down": "Down",
  },
  ar: {
    "apiHealth.title": "حالة الواجهة البرمجية",
    "apiHealth.ok": "جميع الخدمات تعمل",
    "apiHealth.down": "خدمة واحدة على الأقل متوقفة",
    "apiHealth.unreachable": "تعذّر الوصول إلى الواجهة البرمجية",
    "apiHealth.service.database": "قاعدة البيانات",
    "apiHealth.service.redis": "Redis",
    "status.up": "تعمل",
    "status.down": "متوقفة",
  },
});
