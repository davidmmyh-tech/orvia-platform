import { LegalView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "refund");

export default function Page() {
  return <LegalView locale="ar" slug="refund" />;
}
