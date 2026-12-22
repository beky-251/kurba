import LogoutButton from "@/components/LogoutButton";
import Link from "next/link";
import { Suspense } from "react";
import BusinessDetails from "@/components/BusinessDetails";

const navigation = [
  { label: "Overview", href: "/", icon: "grid" },
  { label: "Businesses", href: "/businesses", icon: "building" },
  { label: "Merchant Accounts", href: "/merchant-accounts", icon: "wallet" },
  { label: "Verification Activity", href: "/verification-activity", icon: "activity" },
  { label: "Users & Staff", href: "/users", icon: "users" },
  { label: "Providers", href: "/providers", icon: "layers" },
  { label: "Plans & Pricing", href: "/plans", icon: "credit" },
  { label: "Subscriptions", href: "/subscriptions", icon: "credit" },
  { label: "Billing Payments", href: "/billing-payments", icon: "credit" },
  { label: "Audit Logs", href: "/audit-logs", icon: "file" },
];

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></>,
    building: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M9 21V9h6v12M7 8h2m6 0h2m-10 4h2m6 0h2"/></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18m-5 5h.01M7 5V3h11"/></>,
    activity: <path d="M3 12h4l3-8 4 16 3-8h4"/>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
    credit: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20m-15 5h4"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
  };

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      {paths[name] ?? paths.grid}
    </svg>
  );
}

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">K</div>
        <div>
          <div className="brand-name">KURBA</div>
          <div className="brand-caption">ADMINISTRATION</div>
        </div>
      </div>

      <div className="workspace-label">WORKSPACE</div>

      <nav className="nav-list" aria-label="Main navigation">
        {navigation.map((item) => (
          <Link
            href={item.href}
            key={item.label}
            className={`nav-item ${item.label === "Businesses" ? "nav-active" : ""}`}
            aria-current={item.label === "Businesses" ? "page" : undefined}
          >
            <span className="nav-icon"><Icon name={item.icon}/></span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <a href="#" className="nav-item">
          <span className="nav-icon"><Icon name="grid"/></span>
          <span>Settings</span>
        </a>
        <div className="sidebar-divider"/>
        <div className="admin-profile">
          <div className="profile-avatar">SA</div>
          <div className="profile-details">
            <strong>Platform Admin</strong>
            <span>Super Administrator</span>
          </div>
          <span className="profile-menu">...</span>
        </div>
      </div>
    </aside>
  );
}

async function BusinessDetailsPageContent({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;

  return (
    <div className="dashboard-shell">
      <Sidebar/>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <Link href="/">Workspace</Link>
            <span className="breadcrumb-separator">/</span>
            <Link href="/businesses">Businesses</Link>
            <span className="breadcrumb-separator">/</span>
            <strong>Business details</strong>
          </div>

          <div className="topbar-actions">
            <div className="preview-indicator">
              <span className="preview-dot"/>
              Live data
            </div>
            <div className="topbar-avatar">SA</div>
            <LogoutButton />
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-section">
            <div>
              <div className="eyebrow">PLATFORM MANAGEMENT</div>
              <h1>Business details</h1>
              <p>Review business information, branches, merchant accounts, and team access.</p>
            </div>
            <Link href="/businesses" className="date-chip">
              Back to businesses
            </Link>
          </section>

          <BusinessDetails businessId={businessId}/>

          <footer className="page-footer">
            <span>KURBA | Scan. Verify. Confirm.</span>
            <span>Administration workspace | Business details</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default function BusinessDetailsPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="main-area">
          <div className="page-content">
            <div className="review-panel business-details-state">
              <strong>Loading business details...</strong>
              <p>Preparing the business profile.</p>
            </div>
          </div>
        </main>
      }
    >
      <BusinessDetailsPageContent params={params} />
    </Suspense>
  );
}


