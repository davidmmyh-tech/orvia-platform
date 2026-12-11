import { parseArgs } from "node:util";
import { ResetStaffPasswordService } from "../modules/admin/staff/staff.module";
import { runStaffCommand } from "./staff-cli";

/**
 * Sets a new generated password and ends the person's sessions. For when no admin can sign in.
 *   node dist/scripts/staff-reset-password.js --username first-admin
 */
const { values } = parseArgs({ options: { username: { type: "string" } } });

if (!values.username) {
  process.stderr.write("Usage: staff-reset-password --username <username>\n");
  process.exit(1);
}

void runStaffCommand(async (app) => {
  const { generatedPassword } = await app.get(ResetStaffPasswordService).reset({ username: values.username! }, undefined, null);
  return `New password for "${values.username}" (shown once, pass it on directly): ${generatedPassword}`;
});
