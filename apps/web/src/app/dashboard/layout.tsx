import { UserButton } from "@clerk/nextjs";
import { OrganizationControls } from "../../components/dashboard/organization-controls";
import { Sidebar } from "../../components/dashboard/sidebar";
import { getOrganizationShellContext } from "../../lib/organizations";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { activeOrganization, memberships } = await getOrganizationShellContext();

  return (
    <div className="dashboard-shell">
      <Sidebar />
      <div className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <p className="eyebrow">Active workspace</p>
            <h1>{activeOrganization?.name ?? "No organization selected"}</h1>
          </div>
          <UserButton afterSignOutUrl="/" />
        </header>
        <OrganizationControls
          activeOrganizationId={activeOrganization?.id ?? null}
          memberships={memberships}
        />
        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  );
}
