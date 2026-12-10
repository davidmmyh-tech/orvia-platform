import { LandingView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "");

export default function Page() {
  return <LandingView locale="en" />;
}
