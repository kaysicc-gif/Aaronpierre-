import { createFileRoute } from "@tanstack/react-router";
import { ProsePage } from "@/components/prose-page";

export const Route = createFileRoute("/refunds")({
  component: () => <ProsePage contentKey="refunds" title="Refunds" />,
});
