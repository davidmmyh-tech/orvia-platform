import { ContactView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "contact");

export default function Page() {
  return <ContactView locale="en" />;
}
