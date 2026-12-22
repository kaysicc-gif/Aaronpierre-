import { createFileRoute } from "@tanstack/react-router";
import { ProsePage } from "@/components/prose-page";

export const Route = createFileRoute("/about")({
  component: () => <ProsePage contentKey="about" title="About" />,
});
