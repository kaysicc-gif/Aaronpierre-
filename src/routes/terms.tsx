import { createFileRoute } from "@tanstack/react-router";
import { ProsePage } from "@/components/prose-page";

export const Route = createFileRoute("/terms")({
  component: () => <ProsePage contentKey="terms" title="Terms" />,
});
