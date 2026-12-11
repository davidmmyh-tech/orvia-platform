import { defineMessages } from "../messages";

/** Text inside the shared components of `@orvia/ui/app` (`ui.*`). Arabic copy needs native review before launch. */
export const uiMessages = defineMessages("ui", {
  en: {
    close: "Close",
    "datePicker.placeholder": "Pick a date",
    "datePicker.clear": "Clear date",
    "timePicker.placeholder": "Pick a time",
    "dropzone.prompt": "Drag files here, or",
    "dropzone.browse": "browse",
    "dropzone.hintOne": "One file, up to {size}.",
    "dropzone.hintMany": "Up to {count} files, {size} each.",
    "dropzone.remove": "Remove {name}",
    "dropzone.tooLarge": "{name} is larger than {size}.",
    "dropzone.wrongType": "{name} isn't a supported file type.",
    "dropzone.tooMany": "You can add up to {count} files.",
  },
  ar: {
    close: "إغلاق",
    "datePicker.placeholder": "اختر تاريخًا",
    "datePicker.clear": "مسح التاريخ",
    "timePicker.placeholder": "اختر وقتًا",
    "dropzone.prompt": "اسحب الملفات إلى هنا، أو",
    "dropzone.browse": "تصفّح",
    "dropzone.hintOne": "ملف واحد، حتى {size}.",
    "dropzone.hintMany": "حتى {count} ملفات، {size} لكل ملف.",
    "dropzone.remove": "إزالة {name}",
    "dropzone.tooLarge": "حجم {name} أكبر من {size}.",
    "dropzone.wrongType": "نوع الملف {name} غير مدعوم.",
    "dropzone.tooMany": "يمكنك إضافة {count} ملفات كحد أقصى.",
  },
});
