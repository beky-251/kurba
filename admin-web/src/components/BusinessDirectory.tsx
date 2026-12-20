"use client";

import Link from "next/link";

import { useCallback, useEffect, useState } from "react";

type BusinessStatus = "DRAFT" | "ACTIVE" | "SUSPENDED";
type StatusFilter = "ALL" | BusinessStatus;

type Business = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  countryCode: string;
  status: BusinessStatus;
  createdAt: string;
  updatedAt: string;
  _count: {
    memberships: number;
    branches: number;
    merchantAccounts: number;
  };
};

type DirectoryResponse = {
  items: Business[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const filters: { label: string; value: StatusFilter }[] = [
  { label: "All businesses", value: "ALL" },
  { label: "Active", value: "ACTIVE" },
  { label: "Draft", value: "DRAFT" },
  { label: "Suspended", value: "SUSPENDED" },
];

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "N/A";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(date);
}

function statusLabel(status: BusinessStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export default function BusinessDirectory() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Business[]>([]);
  const [pagination, setPagination] =
    useState<DirectoryResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (status !== "ALL") {
        params.set("status", status);
      }

      if (search.trim()) {
        params.set("search", search.trim());
      }

      const response = await fetch(
        `/api/admin/businesses?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to load businesses.",
        );
      }

      if (
        !Array.isArray(result.items) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error("The backend returned an unexpected response.");
      }

      setItems(result.items as Business[]);
      setPagination(result.pagination as DirectoryResponse["pagination"]);
    } catch (cause) {
      setItems([]);
      setPagination(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load businesses.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBusinesses();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadBusinesses]);

  function changeStatus(nextStatus: StatusFilter) {
    setStatus(nextStatus);
    setPage(1);
  }

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  return (
    <section className="business-directory-panel">
      <div className="business-directory-toolbar">
        <label className="search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <input
            type="search"
            aria-label="Search businesses"
            placeholder="Search name, email, slug or city..."
            value={search}
            maxLength={100}
            onChange={(event) => changeSearch(event.target.value)}
          />
        </label>

        <div className="business-directory-filters" aria-label="Business status filters">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={`filter-chip ${
                status === filter.value ? "filter-selected" : ""
              }`}
              aria-pressed={status === filter.value}
              onClick={() => changeStatus(filter.value)}
            >
              {filter.label}
            </button>
          ))}

          <button
            type="button"
            className="filter-chip"
            onClick={() => void loadBusinesses()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>BUSINESS</th>
              <th>LOCATION</th>
              <th>BRANCHES</th>
              <th>MERCHANT ACCOUNTS</th>
              <th>TEAM MEMBERS</th>
              <th>REGISTERED</th>
              <th>STATUS</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Loading businesses...</strong>
                    <p>Retrieving records from the KURBA backend.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Unable to load businesses</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadBusinesses()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>
                      {search.trim()
                        ? "No matching businesses"
                        : "No businesses registered yet"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another business name, email, slug or city."
                        : "New business registrations will appear here when they are created."}
                    </p>
                    <span className="empty-note">
                      Live backend connection active
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((business) => (
                <tr key={business.id}>
                  <td>
                    <Link href={`/businesses/${business.id}`} className="business-name-link">{business.name}</Link>
                    <div className="table-secondary">{business.slug}</div>
                    {business.email && (
                      <div className="table-secondary">{business.email}</div>
                    )}
                  </td>

                  <td>
                    {business.city || "N/A"}
                    <div className="table-secondary">
                      {business.countryCode}
                    </div>
                  </td>

                  <td>{business._count.branches.toLocaleString()}</td>
                  <td>{business._count.merchantAccounts.toLocaleString()}</td>
                  <td>{business._count.memberships.toLocaleString()}</td>
                  <td>{formatDate(business.createdAt)}</td>

                  <td>
                    <span
                      className={`status-badge status-${business.status.toLowerCase()}`}
                    >
                      {statusLabel(business.status)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && pagination && pagination.total > 0 && (
        <div className="queue-pagination">
          <span>
            Showing {items.length} of {pagination.total.toLocaleString()} businesses
          </span>

          <div>
            <button
              type="button"
              className="filter-chip"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>

            <span className="pagination-page">
              Page {pagination.page} of {Math.max(1, pagination.totalPages)}
            </span>

            <button
              type="button"
              className="filter-chip"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}