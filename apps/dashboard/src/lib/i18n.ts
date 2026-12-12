import { defineMessages, type KeysOf } from "@orvia/i18n";
import { createI18n } from "@orvia/i18n/react";
// messages.ts is a module's second public entry (eslint module-boundaries): a leaf file, so
// importing it never puts this file in an import cycle with the module's pages.
import { accountMessages } from "@/modules/account/messages";
import { approvalsMessages } from "@/modules/approvals/messages";
import { authMessages } from "@/modules/auth/messages";
import { settingsMessages } from "@/modules/settings/messages";
import { workspaceMessages } from "@/modules/workspace/messages";

/** App shell strings. Arabic copy needs native review before launch. */
const appMessages = defineMessages("app", {
  en: { name: "Orvia" },
  ar: { name: "أورفيا" },
});

const navMessages = defineMessages("nav", {
  en: {
    label: "Main",
    home: "Home",
    approvals: "Approvals",
    members: "Members",
    workspaces: "Workspaces",
    account: "Account settings",
    profile: "Your profile",
    language: "Language",
    userMenu: "Your menu",
    signOut: "Sign out",
    switchWorkspace: "Switch workspace",
    addWorkspace: "Add workspace",
    yourAccount: "Your account",
    sharedAccount: "Shared with you",
    "role.owner": "You own this",
    "role.admin": "You're an admin",
    "role.member": "You're a member",
  },
  ar: {
    label: "الرئيسية",
    home: "الرئيسية",
    approvals: "الموافقات",
    members: "الأعضاء",
    workspaces: "مساحات العمل",
    account: "إعدادات الحساب",
    profile: "ملفك الشخصي",
    language: "اللغة",
    userMenu: "قائمتك",
    signOut: "تسجيل الخروج",
    switchWorkspace: "تبديل مساحة العمل",
    addWorkspace: "إضافة مساحة عمل",
    yourAccount: "حسابك",
    sharedAccount: "مشترك معك",
    "role.owner": "أنت المالك",
    "role.admin": "أنت مسؤول",
    "role.member": "أنت عضو",
  },
});

export const { I18nProvider, useT, messages } = createI18n(appMessages, navMessages, accountMessages, approvalsMessages, authMessages, settingsMessages, workspaceMessages);

export type MessageKey = KeysOf<typeof messages>;
