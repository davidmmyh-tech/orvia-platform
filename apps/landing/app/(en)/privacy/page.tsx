import { LegalView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "privacy");

export default function Page() {
  return <LegalView locale="en" slug="privacy" />;
}
