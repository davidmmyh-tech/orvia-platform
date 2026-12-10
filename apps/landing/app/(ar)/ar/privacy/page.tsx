import { LegalView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "privacy");

export default function Page() {
  return <LegalView locale="ar" slug="privacy" />;
}
