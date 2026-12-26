import { pageMetadata, PlanView } from "@/views/pages";

export const generateMetadata = () => pageMetadata("en", "plan");

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PlanView locale="en" search={searchParams} />;
}
