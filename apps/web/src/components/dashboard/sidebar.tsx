import Link from "next/link";

const navItems = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/inventory", label: "Inventory" },
  { href: "/dashboard/findings", label: "Findings" },
  { href: "/dashboard/passports", label: "Passports" },
  { href: "/dashboard/reports", label: "Reports" },
  { href: "/dashboard/connectors", label: "Connectors" },
  { href: "/dashboard/settings", label: "Settings" },
];

export function Sidebar() {
  return (
    <aside className="dashboard-sidebar" aria-label="Dashboard navigation">
      <Link className="dashboard-brand" href="/dashboard">
        AI Passport
      </Link>
      <nav className="dashboard-nav">
        {navItems.map((item) => (
          <Link className="dashboard-nav-link" href={item.href} key={item.href}>
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
