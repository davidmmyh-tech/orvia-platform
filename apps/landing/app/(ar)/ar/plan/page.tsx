import { pageMetadata, PlanView } from "@/views/pages";

export const generateMetadata = () => pageMetadata("ar", "plan");

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PlanView locale="ar" search={searchParams} />;
}
