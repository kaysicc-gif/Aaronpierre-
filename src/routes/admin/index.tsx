import { createFileRoute } from "@tanstack/react-router";
import { AdminDesk } from "@/components/admin-desk";
import { RequireUser } from "@/components/guard";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/admin/")({ component: AdminPage });

function AdminPage() {
  return (
    <Shell>
      <RequireUser>
        <div className="wrap py-12">
          <p className="kicker">Administrator</p>
          <h1 className="mt-2 mb-6 text-5xl">Club desk</h1>
          <AdminDesk />
        </div>
      </RequireUser>
    </Shell>
  );
}
