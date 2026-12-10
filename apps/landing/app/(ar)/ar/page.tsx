import { LandingView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "");

export default function Page() {
  return <LandingView locale="ar" />;
}
