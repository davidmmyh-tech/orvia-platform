import { defineMessages, withCommon } from "@orvia/i18n";
import { useI18n } from "@orvia/i18n/react";

/** Admin UI strings. Arabic copy needs native review before launch. */
export const messages = withCommon(
  defineMessages({
    en: {
      "app.name": "Orvia Admin",
      "nav.monitoring": "Monitoring",
      "monitoring.apiHealth.title": "API health",
      "monitoring.apiHealth.ok": "All services are up",
      "monitoring.apiHealth.down": "At least one service is down",
      "monitoring.apiHealth.unreachable": "The API cannot be reached",
      "monitoring.apiHealth.service.database": "Database",
      "monitoring.apiHealth.service.redis": "Redis",
      "monitoring.status.up": "Up",
      "monitoring.status.down": "Down",
    },
    ar: {
      "app.name": "إدارة أورفيا",
      "nav.monitoring": "المراقبة",
      "monitoring.apiHealth.title": "حالة الواجهة البرمجية",
      "monitoring.apiHealth.ok": "جميع الخدمات تعمل",
      "monitoring.apiHealth.down": "خدمة واحدة على الأقل متوقفة",
      "monitoring.apiHealth.unreachable": "تعذّر الوصول إلى الواجهة البرمجية",
      "monitoring.apiHealth.service.database": "قاعدة البيانات",
      "monitoring.apiHealth.service.redis": "Redis",
      "monitoring.status.up": "تعمل",
      "monitoring.status.down": "متوقفة",
    },
  }),
);

export type MessageKey = keyof (typeof messages)["en"];

/** `const { t, locale, setLocale } = useT()` */
export const useT = () => useI18n<MessageKey>();
