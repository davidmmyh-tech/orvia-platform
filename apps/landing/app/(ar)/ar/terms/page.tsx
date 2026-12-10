import { LegalView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "terms");

export default function Page() {
  return <LegalView locale="ar" slug="terms" />;
}
