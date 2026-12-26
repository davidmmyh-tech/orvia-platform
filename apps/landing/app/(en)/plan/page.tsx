import { pageMetadata, PlanView } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "plan");

export default function Page({ searchParams }: PageProps<"/plan">) {
  return <PlanView locale="en" search={searchParams} />;
}
