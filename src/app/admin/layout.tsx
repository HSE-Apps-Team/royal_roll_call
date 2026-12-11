import { Suspense } from "react";
import AdminNavUI from "./nav";
import { getCurrentAdmin } from "@/actions/admin";
import { requireUser } from "@/lib/auth/guards";
import "../css/shell.css";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="shell">
      {/* Nav shows the signed-in admin, so it streams in at request time */}
      <Suspense fallback={null}>
        <AdminNavLoader />
      </Suspense>

      <main className="shell-main">
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

async function AdminNavLoader() {
  await requireUser("admin");
  const admin = await getCurrentAdmin();

  return <AdminNavUI user={{ fName: admin.fName, lName: admin.lName, role: "Admin" }} />;
}
