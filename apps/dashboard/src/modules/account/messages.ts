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
    "members.description": "مين بيشتغل في مساحات العمل بتاعتك. إنت بتختار كل شخص يفتح أنهي مساحات عمل.",
    "members.column.person": "الشخص",
    "members.column.role": "الدور",
    "members.column.workspaces": "مساحات العمل",
    "members.column.actions": "الإجراءات",
    "members.allWorkspaces": "كل مساحات العمل",
    "members.you": "إنت",
    "role.owner": "المالك",
    "role.admin": "مسؤول",
    "role.member": "عضو",
    "role.makeAdmin": "خليه مسؤول",
    "role.makeMember": "خليه عضو",
    "role.makeAdminLabel": "خلي {name} مسؤول",
    "role.makeMemberLabel": "خلي {name} عضو",

    "invites.title": "لسه ما انضموش",
    "invites.empty": "مفيش دعوات مستنية.",
    "invites.until": "الرابط شغال لحد {date}",
    "invites.by": "{name} دعاه",

    "invite.open": "ادعي حد",
    "invite.title": "ادعي حد",
    "invite.description": "هنبعت له إيميل فيه رابط بيشتغل 7 أيام.",
    "invite.email": "بريده الإلكتروني",
    "invite.workspaces": "مساحات العمل اللي يقدر يفتحها",
    "invite.submit": "ابعت الدعوة",
    "invite.sent": "الدعوة اتبعتت على {email}.",

    "access.open": "غيّر مساحات العمل لـ {name}",
    "access.title": "مساحات العمل لـ {name}",
    "access.description": "التغييرات بتشتغل من أول خطوة جاية ليه في أورفيسترا.",
    "access.submit": "احفظ",

    "remove.open": "شيل {name}",
    "remove.title": "تشيل {name}؟",
    "remove.description":
      "مش هيقدر يدخل الحساب ده تاني من دلوقتي، وهنبلّغه بإيميل. دخوله هو على أورفيسترا هيفضل شغال.",
    "remove.submit": "شيل",

    "inviteActions.resend": "ابعت الدعوة لـ {email} تاني",
    "inviteActions.resent": "اتبعتت تاني.",
    "inviteActions.revoke": "الغي دعوة {email}",
    "inviteActions.revokeTitle": "تلغي دعوة {email}؟",
    "inviteActions.revokeDescription": "الرابط هيقف. تقدر تدعيه تاني بعدين.",
    "inviteActions.revokeSubmit": "الغي الدعوة",

    "workspaces.title": "مساحات العمل",
    "workspaces.description":
      "كل مساحة عمل هي نشاط واحد. إنت بتفتح كل مساحات العمل، والأعضاء بيفتحوا اللي بتديها لهم.",
    "workspaces.column.name": "الاسم",
    "workspaces.locked": "مقفولة",
    "workspaces.lockedNote":
      "مساحة العمل المقفولة زيادة عن اللي باقتك بتغطيه. كل اللي فيها محفوظ ولسه ممكن يتقري. مالك الحساب بيفتحها من صفحة الفواتير.",
    "workspaces.column.actions": "الإجراءات",
    "workspaces.name": "الاسم",

    "add.open": "ضيف مساحة عمل",
    "add.title": "ضيف مساحة عمل",
    "add.description": "إنت بتفتحها على طول. والأعضاء بيفتحوها لما تديهم صلاحية.",
    "add.submit": "ضيف",

    "rename.open": "غيّر اسم {name}",
    "rename.title": "غيّر اسم {name}",
    "rename.submit": "احفظ",

    "delete.open": "احذف {name}",
    "delete.title": "تحذف {name}؟",
    "delete.description":
      "مساحة العمل وكل الشغل اللي فيها هيتحذفوا على طول، وما ينفعش ترجع في ده. الأعضاء اللي كانوا بيستخدموها مش هيقدروا يدخلوها وهيوصلهم إيميل. الفواتير مش هتتغير.",
    "delete.password": "كلمة المرور",
    "delete.wrongPassword": "كلمة المرور مش صح.",
    "delete.submit": "احذف مساحة العمل",
    "delete.lastNote": "الحساب لازم يفضل فيه مساحة عمل واحدة على الأقل.",

    "settings.title": "إعدادات الحساب",
    "settings.description": "خد نسخة من بيانات الحساب ده، أو احذف الحساب.",
    "export.title": "صدّر البيانات",
    "export.description":
      "ملف ZIP فيه تفاصيل الحساب ومساحات العمل والأعضاء والدعوات، وفولدر لملفات كل مساحة عمل.",
    "export.button": "صدّر البيانات",
    "export.again": "جهّز نسخة جديدة",
    "export.preparing":
      "بنجهّز نسخة بياناتك. ممكن تاخد كام دقيقة. هنبعت لك إيميل لما تجهز، فتقدر تسيب الصفحة دي.",
    "export.ready": "نسخة بياناتك جاهزة. تقدر تنزّلها لحد {date}.",
    "export.download": "نزّل ({size})",
    "export.failed": "ما قدرناش نجهّز نسخة بياناتك. جرّب تاني.",
    "danger.title": "احذف الحساب ده",
    "danger.description":
      "كل مساحات العمل وشغلها بيتحذفوا بعد 14 يوم. محدش يقدر يشتغل في الحساب في الوقت ده، وتقدر تلغي الحذف لحد وقتها.",

    "deleteAccount.open": "احذف الحساب",
    "deleteAccount.title": "تحذف الحساب ده؟",
    "deleteAccount.description": "اقرا إيه اللي هيتحذف، وبعدين اكتب كلمة المرور.",
    "deleteAccount.loading": "بنشوف إيه اللي هيتحذف…",
    "deleteAccount.password": "كلمة المرور",
    "deleteAccount.wrongPassword": "كلمة المرور مش صح.",
    "deleteAccount.submit": "احذف الحساب",

    "summary.workspaces": "هتتحذف بكل الشغل اللي فيها: {workspaces}.",
    "summary.members": "ناس تانية مش هتقدر تدخل: {count}.",
    "summary.stops": "محدش يقدر يشتغل في الحساب من دلوقتي. هيتحذف يوم {date}، إلا لو لغيت قبل كده.",
    "summary.userGoes": "المستخدم بتاعك ودخولك على أورفيسترا هيتحذفوا معاه.",
    "summary.userStays": "المستخدم بتاعك على أورفيسترا هيفضل، عشان إنت كمان بتشتغل في:",

    "deletion.loading": "بنفتح تفاصيل الحذف…",
    "deletion.title": "الحساب ده بيتحذف",
    "deletion.description": "محدش يقدر يشتغل فيه. هيتحذف يوم {date}، إلا لو لغيت.",
    "deletion.cancel": "الغي الحذف",
  },
});
