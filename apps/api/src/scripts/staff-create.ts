import { parseArgs } from "node:util";
import { StaffRole } from "@/generated/prisma/enums";
import { CreateStaffService } from "@/modules/admin/staff/staff.module";
import { runStaffCommand } from "./staff-cli";

/**
 * Creates a staff account and prints a generated password once. Used for the first admin.
 *   node dist/scripts/staff-create.js --username first-admin --name "First Admin" --role admin
 */
const { values } = parseArgs({
  options: {
    username: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "admin" },
  },
});

const ROLES: readonly string[] = Object.values(StaffRole);
if (!values.username || !values.name || !ROLES.includes(values.role ?? "")) {
  process.stderr.write(`Usage: staff-create --username <username> --name "<display name>" [--role ${ROLES.join("|")}]\n`);
  process.exit(1);
}

void runStaffCommand(async (app) => {
  const { account, generatedPassword } = await app
    .get(CreateStaffService)
    .create({ username: values.username!.toLowerCase(), displayName: values.name!, role: values.role as StaffRole }, null);
  return `Created ${account.role} "${account.username}".\nPassword (shown once, pass it on directly): ${generatedPassword}`;
});
