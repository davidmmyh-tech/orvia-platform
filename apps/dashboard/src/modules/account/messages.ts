import { defineMessages } from "@orvistra/i18n";

/** Account module strings (`account.*`): members, invites and workspaces. Arabic copy needs native review before launch. */
export const accountMessages = defineMessages("account", {
  en: {
    "members.title": "Members",
    "members.description":
      "Who works in your workspaces. You choose which workspaces each person opens.",
    "members.column.person": "Person",
    "members.column.role": "Role",
    "members.column.workspaces": "Workspaces",
    "members.column.actions": "Actions",
    "members.allWorkspaces": "Every workspace",
    "members.you": "You",
    "role.owner": "Owner",
    "role.admin": "Admin",
    "role.member": "Member",
    "role.makeAdmin": "Make admin",
    "role.makeMember": "Make member",
    "role.makeAdminLabel": "Make {name} an admin",
    "role.makeMemberLabel": "Make {name} a member",

    "invites.title": "Waiting to join",
    "invites.empty": "No invites waiting.",
    "invites.until": "Link works until {date}",
    "invites.by": "Invited by {name}",

    "invite.open": "Invite someone",
    "invite.title": "Invite someone",
    "invite.description": "We'll email them a link that works for 7 days.",
    "invite.email": "Their email",
    "invite.workspaces": "Workspaces they can open",
    "invite.submit": "Send invite",
    "invite.sent": "Invite sent to {email}.",

    "access.open": "Change workspaces for {name}",
    "access.title": "Workspaces for {name}",
    "access.description": "Changes apply from their next step in Orvistra.",
    "access.submit": "Save",

    "remove.open": "Remove {name}",
    "remove.title": "Remove {name}?",
    "remove.description":
      "They lose access to this account at once, and we tell them by email. Their own Orvistra sign-in keeps working.",
    "remove.submit": "Remove",

    "inviteActions.resend": "Send the invite to {email} again",
    "inviteActions.resent": "Sent again.",
    "inviteActions.revoke": "Revoke the invite for {email}",
    "inviteActions.revokeTitle": "Revoke the invite for {email}?",
    "inviteActions.revokeDescription": "The link stops working. You can invite them again later.",
    "inviteActions.revokeSubmit": "Revoke",

    "workspaces.title": "Workspaces",
    "workspaces.description":
      "Each workspace is one business. You open every workspace; members open the ones you give them.",
    "workspaces.column.name": "Name",
    "workspaces.locked": "Locked",
    "workspaces.lockedNote":
      "A locked workspace is beyond what your plan covers. Everything in it is kept and can still be read. The account's owner unlocks it under Billing.",
    "workspaces.column.actions": "Actions",
    "workspaces.name": "Name",

    "add.open": "Add workspace",
    "add.title": "Add a workspace",
    "add.description": "You open it at once. Members open it when you give them access.",
    "add.submit": "Add",

    "rename.open": "Rename {name}",
    "rename.title": "Rename {name}",
    "rename.submit": "Save",

    "delete.open": "Delete {name}",
    "delete.title": "Delete {name}?",
    "delete.description":
      "The workspace and all its work are deleted at once, and this can't be undone. Members who used it lose access and get an email. Billing doesn't change.",
    "delete.password": "Your password",
    "delete.wrongPassword": "That password isn't right.",
    "delete.submit": "Delete workspace",
    "delete.lastNote": "An account keeps at least one workspace.",

    "settings.title": "Account settings",
    "settings.description": "Take a copy of this account's data, or delete the account.",
    "export.title": "Export data",
    "export.description":
      "A ZIP file with the account's details, workspaces, members and invites, and a folder for each workspace's files.",
    "export.button": "Export data",
    "export.again": "Prepare a new export",
    "export.preparing":
      "We're preparing your export. It can take a few minutes. We'll email you when it's ready, so you can leave this page.",
    "export.ready": "Your export is ready. You can download it until {date}.",
    "export.download": "Download ({size})",
    "export.failed": "We couldn't prepare your export. Try again.",
    "danger.title": "Delete this account",
    "danger.description":
      "Every workspace and its work are deleted after 14 days. Nobody can work in the account in the meantime, and you can cancel until then.",

    "deleteAccount.open": "Delete account",
    "deleteAccount.title": "Delete this account?",
    "deleteAccount.description": "Read what this deletes, then enter your password.",
    "deleteAccount.loading": "Checking what this deletes…",
    "deleteAccount.password": "Your password",
    "deleteAccount.wrongPassword": "That password isn't right.",
    "deleteAccount.submit": "Delete account",

    "summary.workspaces": "Deleted with all their work: {workspaces}.",
    "summary.members": "Other people who lose access: {count}.",
    "summary.stops":
      "Nobody can work in the account from now on. It is deleted on {date}, unless you cancel before then.",
    "summary.userGoes": "Your Orvistra user and sign-in are deleted with it.",
    "summary.userStays": "Your Orvistra user stays, because you also work in:",

    "deletion.loading": "Opening the deletion…",
    "deletion.title": "This account is being deleted",
    "deletion.description": "Nobody can work in it. It is deleted on {date}, unless you cancel.",
    "deletion.cancel": "Cancel deletion",
  },
  ar: {
    "members.title": "الأعضاء",
    "members.description": "من يعمل في مساحات عملك. أنت تختار المساحات التي يفتحها كل شخص.",
    "members.column.person": "الشخص",
    "members.column.role": "الدور",
    "members.column.workspaces": "مساحات العمل",
    "members.column.actions": "الإجراءات",
    "members.allWorkspaces": "كل مساحات العمل",
    "members.you": "أنت",
    "role.owner": "المالك",
    "role.admin": "مسؤول",
    "role.member": "عضو",
    "role.makeAdmin": "جعله مسؤولًا",
    "role.makeMember": "جعله عضوًا",
    "role.makeAdminLabel": "جعل {name} مسؤولًا",
    "role.makeMemberLabel": "جعل {name} عضوًا",

    "invites.title": "بانتظار الانضمام",
    "invites.empty": "لا توجد دعوات بانتظار الرد.",
    "invites.until": "يعمل الرابط حتى {date}",
    "invites.by": "دعاه {name}",

    "invite.open": "دعوة شخص",
    "invite.title": "دعوة شخص",
    "invite.description": "سنرسل إليه رابطًا يعمل لمدة 7 أيام.",
    "invite.email": "بريده الإلكتروني",
    "invite.workspaces": "مساحات العمل التي يمكنه فتحها",
    "invite.submit": "إرسال الدعوة",
    "invite.sent": "أُرسلت الدعوة إلى {email}.",

    "access.open": "تغيير مساحات العمل لـ {name}",
    "access.title": "مساحات العمل لـ {name}",
    "access.description": "تسري التغييرات من خطوته التالية في أورفيسترا.",
    "access.submit": "حفظ",

    "remove.open": "إزالة {name}",
    "remove.title": "إزالة {name}؟",
    "remove.description":
      "سيفقد الوصول إلى هذا الحساب فورًا، وسنخبره بالبريد. يبقى تسجيل دخوله إلى أورفيسترا يعمل.",
    "remove.submit": "إزالة",

    "inviteActions.resend": "إعادة إرسال الدعوة إلى {email}",
    "inviteActions.resent": "أُعيد الإرسال.",
    "inviteActions.revoke": "إلغاء الدعوة لـ {email}",
    "inviteActions.revokeTitle": "إلغاء الدعوة لـ {email}؟",
    "inviteActions.revokeDescription": "سيتوقف الرابط عن العمل. يمكنك دعوته مجددًا لاحقًا.",
    "inviteActions.revokeSubmit": "إلغاء الدعوة",

    "workspaces.title": "مساحات العمل",
    "workspaces.description":
      "كل مساحة عمل نشاط تجاري واحد. أنت تفتح كل المساحات، والأعضاء يفتحون ما تمنحه لهم.",
    "workspaces.column.name": "الاسم",
    "workspaces.locked": "مقفلة",
    "workspaces.lockedNote":
      "مساحة العمل المقفلة خارج ما تشمله خطتك. كل ما فيها محفوظ ويمكن قراءته. مالك الحساب يفتحها من صفحة الفوترة.",
    "workspaces.column.actions": "الإجراءات",
    "workspaces.name": "الاسم",

    "add.open": "إضافة مساحة عمل",
    "add.title": "إضافة مساحة عمل",
    "add.description": "تفتحها أنت فورًا. ويفتحها الأعضاء عندما تمنحهم الوصول.",
    "add.submit": "إضافة",

    "rename.open": "إعادة تسمية {name}",
    "rename.title": "إعادة تسمية {name}",
    "rename.submit": "حفظ",

    "delete.open": "حذف {name}",
    "delete.title": "حذف {name}؟",
    "delete.description":
      "ستُحذف مساحة العمل وكل عملها فورًا، ولا يمكن التراجع عن ذلك. يفقد الأعضاء الذين استخدموها الوصول ويصلهم بريد بذلك. لا تتغير الفوترة.",
    "delete.password": "كلمة المرور",
    "delete.wrongPassword": "كلمة المرور غير صحيحة.",
    "delete.submit": "حذف مساحة العمل",
    "delete.lastNote": "يحتفظ الحساب بمساحة عمل واحدة على الأقل.",

    "settings.title": "إعدادات الحساب",
    "settings.description": "احصل على نسخة من بيانات هذا الحساب، أو احذف الحساب.",
    "export.title": "تصدير البيانات",
    "export.description":
      "ملف ZIP فيه تفاصيل الحساب ومساحات العمل والأعضاء والدعوات، ومجلد لملفات كل مساحة عمل.",
    "export.button": "تصدير البيانات",
    "export.again": "تجهيز تصدير جديد",
    "export.preparing":
      "نجهّز تصديرك الآن. قد يستغرق ذلك بضع دقائق. سنرسل إليك بريدًا عند جاهزيته، ويمكنك مغادرة هذه الصفحة.",
    "export.ready": "تصديرك جاهز. يمكنك تنزيله حتى {date}.",
    "export.download": "تنزيل ({size})",
    "export.failed": "تعذّر تجهيز تصديرك. حاول مرة أخرى.",
    "danger.title": "حذف هذا الحساب",
    "danger.description":
      "تُحذف كل مساحات العمل وعملها بعد 14 يومًا. لا يمكن لأحد العمل في الحساب خلال ذلك، ويمكنك الإلغاء حتى ذلك الحين.",

    "deleteAccount.open": "حذف الحساب",
    "deleteAccount.title": "حذف هذا الحساب؟",
    "deleteAccount.description": "اقرأ ما سيُحذف، ثم أدخل كلمة المرور.",
    "deleteAccount.loading": "جارٍ التحقق مما سيُحذف…",
    "deleteAccount.password": "كلمة المرور",
    "deleteAccount.wrongPassword": "كلمة المرور غير صحيحة.",
    "deleteAccount.submit": "حذف الحساب",

    "summary.workspaces": "تُحذف مع كل عملها: {workspaces}.",
    "summary.members": "عدد الأشخاص الآخرين الذين يفقدون الوصول: {count}.",
    "summary.stops": "لا يمكن لأحد العمل في الحساب من الآن. يُحذف في {date}، ما لم تُلغِ قبل ذلك.",
    "summary.userGoes": "يُحذف مستخدمك وتسجيل دخولك في أورفيسترا معه.",
    "summary.userStays": "يبقى مستخدمك في أورفيسترا، لأنك تعمل أيضًا في:",

    "deletion.loading": "جارٍ فتح الحذف…",
    "deletion.title": "هذا الحساب قيد الحذف",
    "deletion.description": "لا يمكن لأحد العمل فيه. يُحذف في {date}، ما لم تُلغِ.",
    "deletion.cancel": "إلغاء الحذف",
  },
});
