/** The admin's staff page, `/staff` (staff-login.md). Admins only. */
import { createRoute, redirect } from "@tanstack/react-router";
import { signedInRoute } from "@/root-route";
import { CreateStaffDialog } from "./features/create-staff/create-staff.dialog";
import { ResetPasswordDialog } from "./features/reset-password/reset-password.dialog";
import { StaffListPage } from "./features/staff-list/staff-list.page";
import { UpdateStaffControls } from "./features/update-staff/update-staff.controls";

function StaffRoute() {
  const { staff } = staffRoute.useRouteContext();
  return (
    <StaffListPage
      currentStaffId={staff.id}
      toolbar={<CreateStaffDialog />}
      rowActions={(account, isSelf) => (
        <>
          <ResetPasswordDialog account={account} />
          {!isSelf && <UpdateStaffControls account={account} />}
        </>
      )}
    />
  );
}

const staffRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/staff",
  beforeLoad: ({ context }) => {
    if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
  },
  component: StaffRoute,
});

export const staffRoutes = [staffRoute] as const;
