import LogoutButton from "@/components/LogoutButton";
import MerchantAccountQueue from "@/components/MerchantAccountQueue";
import DashboardStats from "@/components/DashboardStats";
const navigation = [
  { label: "Overview", icon: "grid", active: true },
  { label: "Businesses", href: "/businesses", icon: "building" },
  { label: "Merchant Accounts", icon: "wallet", badge: "Review" },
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
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
    credit: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20m-15 5h4"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a8 8 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1 0 1.8Z"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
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
          <a
            href={item.href ?? "#"}
            key={item.label}
            className={`nav-item ${item.active ? "nav-active" : ""}`}
            aria-current={item.active ? "page" : undefined}
          >
            <span className="nav-icon"><Icon name={item.icon}/></span>
            <span>{item.label}</span>
            {item.badge && <span className="nav-badge">{item.badge}</span>}
          </a>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <a href="#" className="nav-item">
          <span className="nav-icon"><Icon name="settings"/></span>
          <span>Settings</span>
        </a>
        <div className="sidebar-divider"/>
        <div className="admin-profile">
          <div className="profile-avatar">SA</div>
          <div className="profile-details">
            <strong>Platform Admin</strong>
            <span>Super Administrator</span>
          </div>
          <span className="profile-menu">Ãƒâ€šÃ‚Â·Ãƒâ€šÃ‚Â·Ãƒâ€šÃ‚Â·</span>
        </div>
      </div>
    </aside>
  );
}

export default function Home() {
  return (
    <div className="dashboard-shell">
      <Sidebar/>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>Overview</strong>
          </div>

          <div className="topbar-actions">
            <div className="preview-indicator">
              <span className="preview-dot"/>
              Preview mode
            </div>
            <button className="icon-button" aria-label="Notifications">
              <Icon name="bell"/>
              <span className="notification-dot"/>
            </button>
            <div className="topbar-avatar">SA</div>
            <LogoutButton />
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-section">
            <div>
              <div className="eyebrow">PLATFORM OVERVIEW</div>
              <h1>Good day, Administrator</h1>
              <p>Monitor your platform and manage merchant operations.</p>
            </div>
            <div className="date-chip">KURBA Platform</div>
          </section>

          <DashboardStats />

          <section className="review-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">MERCHANT OPERATIONS</div>
                <h2>Merchant account reviews</h2>
                <p>Review merchant accounts and manage verification decisions.</p>
              </div>
              <a href="#" className="secondary-button">
                View all accounts <Icon name="arrow"/>
              </a>
            </div>

            <MerchantAccountQueue />
            </section>

          <section className="bottom-grid">
            <article className="info-panel">
              <div className="panel-heading compact-heading">
                <div>
                  <h2>Platform activity</h2>
                  <p>Recent administrative events</p>
                </div>
                <span className="subtle-label">LIVE DATA PENDING</span>
              </div>
              <div className="activity-empty">
                <div className="activity-line"/>
                <div>
                  <strong>Activity feed not connected</strong>
                  <p>Audit events will appear here after API integration.</p>
                </div>
              </div>
            </article>

            <article className="security-panel">
              <div className="security-icon"><Icon name="shield"/></div>
              <div>
                <div className="eyebrow">SECURITY</div>
                <h2>Protected administration</h2>
                <p>
                  Administrative access will be enforced by the KURBA backend
                  using verified Super Admin permissions.
                </p>
              </div>
            </article>
          </section>

          <footer className="page-footer">
            <span>KURBA Ãƒâ€šÃ‚Â· Scan. Verify. Confirm.</span>
            <span>Administration workspace Ãƒâ€šÃ‚Â· Preview</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

