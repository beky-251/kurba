"use client";

import { useCallback, useEffect, useState } from "react";

type BusinessDetailsData = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  countryCode: string;
  defaultLanguage: string;
  timezone: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  branches: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    isMain: boolean;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  merchantAccounts: {
    id: string;
    accountName: string;
    maskedAccountNumber: string | null;
    currency: string;
    status: string;
    isDefault: boolean;
    verifiedAt: string | null;
    createdAt: string;
    branch: { id: string; name: string } | null;
    provider: { id: string; name: string; code: string };
  }[];
  memberships: {
    id: string;
    role: string;
    status: string;
    joinedAt: string | null;
    createdAt: string;
    user: {
      id: string;
      email: string;
      firstName: string | null;
      lastName: string | null;
      phone: string | null;
      status: string;
      createdAt: string;
    };
  }[];
  _count: {
    branches: number;
    merchantAccounts: number;
    memberships: number;
  };
};

function formatDate(value: string | null) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function displayName(
  user: BusinessDetailsData["memberships"][number]["user"],
) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return name || user.email;
}

function statusClass(status: string) {
  return `status-badge status-${status.toLowerCase()}`;
}

export default function BusinessDetails({
  businessId,
}: {
  businessId: string;
}) {
  const [business, setBusiness] = useState<BusinessDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBusiness = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/businesses/${encodeURIComponent(businessId)}`,
        { method: "GET", cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to load business details.",
        );
      }

      if (
        !result ||
        typeof result.id !== "string" ||
        !Array.isArray(result.branches) ||
        !Array.isArray(result.merchantAccounts) ||
        !Array.isArray(result.memberships)
      ) {
        throw new Error("The backend returned an unexpected response.");
      }

      setBusiness(result as BusinessDetailsData);
    } catch (cause) {
      setBusiness(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load business details.",
      );
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBusiness();
    }, 200);

    return () => window.clearTimeout(timer);
  }, [loadBusiness]);

  if (loading) {
    return (
      <div className="review-panel business-details-state">
        <strong>Loading business details...</strong>
        <p>Retrieving the business profile from the KURBA backend.</p>
      </div>
    );
  }

  if (error || !business) {
    return (
      <div className="review-panel business-details-state">
        <strong>Unable to load business</strong>
        <p>{error || "Business details are unavailable."}</p>
        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadBusiness()}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="business-details">
      <section className="business-details-summary">
        <div className="business-details-heading">
          <div>
            <div className="eyebrow">BUSINESS PROFILE</div>
            <h2>{business.name}</h2>
            <p>{business.slug}</p>
          </div>
          <span className={statusClass(business.status)}>
            {business.status}
          </span>
        </div>

        {business.description && <p>{business.description}</p>}

        <div className="business-details-stats">
          <div>
            <strong>{business._count.branches}</strong>
            <span>Branches</span>
          </div>
          <div>
            <strong>{business._count.merchantAccounts}</strong>
            <span>Merchant accounts</span>
          </div>
          <div>
            <strong>{business._count.memberships}</strong>
            <span>Team members</span>
          </div>
        </div>
      </section>

      <section className="review-panel business-details-section">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">BUSINESS INFORMATION</div>
            <h2>Profile details</h2>
          </div>
        </div>

        <div className="business-details-grid">
          <div><span>Business name</span><strong>{business.name}</strong></div>
          <div><span>Slug</span><strong>{business.slug}</strong></div>
          <div><span>Email</span><strong>{business.email || "N/A"}</strong></div>
          <div><span>Phone</span><strong>{business.phone || "N/A"}</strong></div>
          <div><span>City</span><strong>{business.city || "N/A"}</strong></div>
          <div><span>Country</span><strong>{business.countryCode}</strong></div>
          <div><span>Address</span><strong>{business.address || "N/A"}</strong></div>
          <div><span>Language</span><strong>{business.defaultLanguage}</strong></div>
          <div><span>Timezone</span><strong>{business.timezone}</strong></div>
          <div><span>Registered</span><strong>{formatDate(business.createdAt)}</strong></div>
          <div><span>Last updated</span><strong>{formatDate(business.updatedAt)}</strong></div>
        </div>
      </section>

      <section className="review-panel business-details-section">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">LOCATIONS</div>
            <h2>Branches</h2>
          </div>
        </div>

        {business.branches.length === 0 ? (
          <p className="business-details-empty">No branches registered.</p>
        ) : (
          <div className="business-details-list">
            {business.branches.map((branch) => (
              <article key={branch.id} className="business-details-card">
                <div>
                  <strong>{branch.name}</strong>
                  <p>{branch.address || branch.city || "No address provided"}</p>
                  <span>{branch.slug}</span>
                </div>
                <div className="business-details-card-meta">
                  {branch.isMain && <span className="filter-chip">Main branch</span>}
                  <span className={statusClass(branch.isActive ? "ACTIVE" : "SUSPENDED")}>
                    {branch.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="review-panel business-details-section">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">PAYMENT DESTINATIONS</div>
            <h2>Merchant accounts</h2>
          </div>
        </div>

        {business.merchantAccounts.length === 0 ? (
          <p className="business-details-empty">No merchant accounts registered.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ACCOUNT</th>
                  <th>PROVIDER</th>
                  <th>BRANCH</th>
                  <th>CURRENCY</th>
                  <th>STATUS</th>
                  <th>VERIFIED</th>
                </tr>
              </thead>
              <tbody>
                {business.merchantAccounts.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <strong>{account.accountName}</strong>
                      <div className="table-secondary">
                        {account.maskedAccountNumber || "Number unavailable"}
                      </div>
                      {account.isDefault && (
                        <span className="table-secondary">Default account</span>
                      )}
                    </td>
                    <td>{account.provider.name}</td>
                    <td>{account.branch?.name || "Business-wide"}</td>
                    <td>{account.currency}</td>
                    <td>
                      <span className={statusClass(account.status)}>
                        {account.status}
                      </span>
                    </td>
                    <td>{formatDate(account.verifiedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="review-panel business-details-section">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">ACCESS MANAGEMENT</div>
            <h2>Business team</h2>
          </div>
        </div>

        {business.memberships.length === 0 ? (
          <p className="business-details-empty">No team members registered.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>TEAM MEMBER</th>
                  <th>ROLE</th>
                  <th>ACCOUNT STATUS</th>
                  <th>JOINED</th>
                </tr>
              </thead>
              <tbody>
                {business.memberships.map((membership) => (
                  <tr key={membership.id}>
                    <td>
                      <strong>{displayName(membership.user)}</strong>
                      <div className="table-secondary">{membership.user.email}</div>
                    </td>
                    <td>{membership.role.replaceAll("_", " ")}</td>
                    <td>
                      <span className={statusClass(membership.status)}>
                        {membership.status}
                      </span>
                    </td>
                    <td>{formatDate(membership.joinedAt || membership.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}