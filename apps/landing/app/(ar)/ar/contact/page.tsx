import { ContactView, pageMetadata } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "contact");

export default function Page() {
  return <ContactView locale="ar" />;
}
