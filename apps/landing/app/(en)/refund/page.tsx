import { LegalView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "refund");

export default function Page() {
  return <LegalView locale="en" slug="refund" />;
}
