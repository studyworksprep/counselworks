import { getWorkflowTemplates } from "@/lib/db/queries";
import { TemplatesView } from "./templates-view";

interface Props {
  searchParams: Promise<{ category?: string }>;
}

export default async function WorkflowsPage({ searchParams }: Props) {
  const params = await searchParams;
  return <TemplatesView templates={await getWorkflowTemplates({ category: params.category })} />;
}
