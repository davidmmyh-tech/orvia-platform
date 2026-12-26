import { pageMetadata, PlanView } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "plan");

export default function Page({ searchParams }: PageProps<"/ar/plan">) {
  return <PlanView locale="ar" search={searchParams} />;
}
