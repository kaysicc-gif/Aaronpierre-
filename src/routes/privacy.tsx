import { createFileRoute } from "@tanstack/react-router";
import { ProsePage } from "@/components/prose-page";

export const Route = createFileRoute("/privacy")({
  component: () => <ProsePage contentKey="privacy" title="Privacy" />,
});
