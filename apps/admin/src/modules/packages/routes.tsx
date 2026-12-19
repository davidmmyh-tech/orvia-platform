/**
 * The admin's packages pages: the list, one package, the pricing text, the trial settings and add-on
 * prices (packages-and-prices.md). Admins only.
 */
import { createRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { Button } from "@orvistra/ui/ui/button";
import { ArrowLeft, Gift, PackagePlus, Type } from "lucide-react";
import { signedInRoute } from "@/root-route";
import { AddOnPricesPage } from "./features/add-on-prices/add-on-prices.page";
import { CreatePackageDialog } from "./features/create-package/create-package.dialog";
import { PackageDetailPage } from "./features/package-detail/package-detail.page";
import { PackageListPage } from "./features/package-list/package-list.page";
import { PackageStatusActions } from "./features/package-status/package-status.dialogs";
import { PricingTextPage } from "./features/pricing-text/pricing-text.page";
import { TrialSettingsPage } from "./features/trial-settings/trial-settings.page";
import { VatNotesDialog } from "./features/vat-notes/vat-notes.dialog";

/** Staff admins only: editors go to the CMS. The API checks again. */
const adminOnly = ({ context }: { context: { staff: { role: string } } }) => {
  if (context.staff.role !== "admin") throw redirect({ to: "/cms" });
};

function PackageListRoute() {
  const navigate = useNavigate();
  return (
    <PackageListPage
      packageLink={(pkg, children) => (
        <Link to="/packages/$packageId" params={{ packageId: pkg.id }} className="underline-offset-4 hover:underline">
          {children}
        </Link>
      )}
      actions={
        <>
          <Button asChild variant="outline">
            <Link to="/packages/trial">
              <Gift aria-hidden />
              Free trial
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/packages/add-ons">
              <PackagePlus aria-hidden />
              Add-ons
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/packages/landing-text">
              <Type aria-hidden />
              Landing text
            </Link>
          </Button>
          <VatNotesDialog />
          <CreatePackageDialog onCreated={(pkg) => void navigate({ to: "/packages/$packageId", params: { packageId: pkg.id } })} />
        </>
      }
    />
  );
}

/** Packages and prices (docs/features/billing/packages-and-prices.md). */
const packageListRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/packages", beforeLoad: adminOnly, component: PackageListRoute });

function PackageRoute() {
  const { packageId } = packageRoute.useParams();
  const navigate = useNavigate();
  return (
    <PackageDetailPage
      packageId={packageId}
      back={
        <Link to="/packages" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          All packages
        </Link>
      }
      statusActions={(pkg) => <PackageStatusActions pkg={pkg} onDeleted={() => void navigate({ to: "/packages" })} />}
    />
  );
}

const packageRoute = createRoute({ getParentRoute: () => signedInRoute, path: "/packages/$packageId", beforeLoad: adminOnly, component: PackageRoute });

const backToPackages = (
  <Link to="/packages" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
    <ArrowLeft className="size-4 rtl:rotate-180" />
    All packages
  </Link>
);

/** The pricing section's own text (title, switches, period names, saving line). */
const pricingTextRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/packages/landing-text",
  beforeLoad: adminOnly,
  component: () => <PricingTextPage back={backToPackages} />,
});

/** The free trial: on or off, days, limits and its landing card (docs/features/billing/trial-and-limits.md). */
const trialRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/packages/trial",
  beforeLoad: adminOnly,
  component: () => <TrialSettingsPage back={backToPackages} />,
});

/** Add-on prices and the numbers to watch (add-ons-and-credits.md). */
const addOnsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/packages/add-ons",
  beforeLoad: adminOnly,
  component: () => <AddOnPricesPage back={backToPackages} />,
});

export const packagesRoutes = [packageListRoute, pricingTextRoute, trialRoute, addOnsRoute, packageRoute] as const;
