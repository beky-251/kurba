"use client";

import { useCallback, useEffect, useState } from "react";

type VerificationStatus =
  | "SUCCESS"
  | "PENDING"
  | "MISMATCH"
  | "DUPLICATE"
  | "NOT_FOUND"
  | "UNAVAILABLE"
  | "FAILED";

type ActivityResult = {
  id: string;
  status: VerificationStatus;
  source: string | null;
  providerStatus: string | null;
  amountMinor: string | null;
  currency: string | null;
  reasonCode: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

type Activity = {
  id: string;
  submittedReference: string;
  expectedAmountMinor: string | null;
  currency: string;
  method: string;
  status: VerificationStatus;
  createdAt: string;
  business: {
    id: string;
    name: string;
    slug: string;
  };
  branch: {
    id: string;
    name: string;
  } | null;
  merchantAccount: {
    id: string;
    accountName: string;
    maskedAccountNumber: string | null;
    currency: string;
    provider: {
      id: string;
      name: string;
      code: string;
    };
  };
  requestedBy: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
  };
  result: ActivityResult | null;
};

type ActivityResponse = {
  items: Activity[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type StatusFilter = "ALL" | VerificationStatus;

const filters: { label: string; value: StatusFilter }[] = [
  { label: "All activity", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Success", value: "SUCCESS" },
  { label: "Mismatch", value: "MISMATCH" },
  { label: "Duplicate", value: "DUPLICATE" },
  { label: "Not found", value: "NOT_FOUND" },
  { label: "Unavailable", value: "UNAVAILABLE" },
  { label: "Failed", value: "FAILED" },
];

function label(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value: string | null) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatAmount(amount: string | null, currency: string) {
  if (amount === null) return "Not provided";

  try {
    const minorUnits = BigInt(amount);
    const majorUnits = Number(minorUnits) / 100;

    if (!Number.isFinite(majorUnits)) return `${amount} minor units`;

    return `${majorUnits.toLocaleString("en", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${currency}`;
  } catch {
    return `${amount} minor units`;
  }
}

function requesterName(activity: Activity) {
  const name = [
    activity.requestedBy.firstName,
    activity.requestedBy.lastName,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  return name || activity.requestedBy.email;
}

export default function VerificationActivity() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Activity[]>([]);
  const [pagination, setPagination] =
    useState<ActivityResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (status !== "ALL") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());

      const response = await fetch(
        `/api/admin/verification-activity?${params.toString()}`,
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
            : "Unable to retrieve verification activity.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error(
          "The server returned an invalid verification activity response.",
        );
      }

      setItems(result.items);
      setPagination(result.pagination);
    } catch (loadError) {
      setItems([]);
      setPagination(null);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to retrieve verification activity.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadActivity();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadActivity]);

  function changeStatus(value: StatusFilter) {
    setStatus(value);
    setPage(1);
  }

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  return (
    <section className="business-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">VERIFICATION MONITORING</div>
          <h2>Verification Activity</h2>
          <p>
            Review verification requests and their recorded results.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadActivity()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="business-directory-filters">
        {filters.map((filter) => (
          <button
            type="button"
            key={filter.value}
            className={`filter-chip ${
              status === filter.value ? "filter-selected" : ""
            }`}
            onClick={() => changeStatus(filter.value)}
            aria-pressed={status === filter.value}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="users-directory-search">
        <input
          type="search"
          className="search-field"
          placeholder="Search reference, business, account or requester..."
          value={search}
          maxLength={100}
          onChange={(event) => changeSearch(event.target.value)}
          aria-label="Search verification activity"
        />
        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} requests`
            : "Live verification records"}
        </span>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Business</th>
              <th>Reference</th>
              <th>Expected amount</th>
              <th>Merchant account</th>
              <th>Method</th>
              <th>Requested by</th>
              <th>Created</th>
              <th>Verification status</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <strong>Loading verification activity...</strong>
                    <p>Retrieving records from the KURBA backend.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <strong>Unable to load verification activity</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadActivity()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <strong>
                      {search.trim()
                        ? "No matching verification requests"
                        : "No verification activity yet"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another reference, business, account or requester."
                        : "Real verification requests will appear here when recorded."}
                    </p>
                    <span className="empty-note">
                      No demonstration records are displayed.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((activity) => {
                const effectiveStatus =
                  activity.result?.status ?? activity.status;

                return (
                  <tr key={activity.id}>
                    <td>
                      <strong>{activity.business.name}</strong>
                      <div className="table-secondary">
                        {activity.branch?.name ?? "Business-wide"}
                      </div>
                    </td>

                    <td>
                      <strong>{activity.submittedReference}</strong>
                      {activity.result?.reasonCode && (
                        <div className="table-secondary">
                          {label(activity.result.reasonCode)}
                        </div>
                      )}
                    </td>

                    <td>
                      {formatAmount(
                        activity.expectedAmountMinor,
                        activity.currency,
                      )}
                    </td>

                    <td>
                      <strong>{activity.merchantAccount.accountName}</strong>
                      <div className="table-secondary">
                        {activity.merchantAccount.provider.name}
                      </div>
                      {activity.merchantAccount.maskedAccountNumber && (
                        <div className="table-secondary">
                          {activity.merchantAccount.maskedAccountNumber}
                        </div>
                      )}
                    </td>

                    <td>{label(activity.method)}</td>

                    <td>
                      <strong>{requesterName(activity)}</strong>
                      <div className="table-secondary">
                        {activity.requestedBy.email}
                      </div>
                    </td>

                    <td>{formatDate(activity.createdAt)}</td>

                    <td>
                      <span
                        className={`status-badge status-${effectiveStatus.toLowerCase()}`}
                      >
                        {label(effectiveStatus)}
                      </span>
                      {activity.result?.verifiedAt && (
                        <div className="table-secondary">
                          Verified: {formatDate(activity.result.verifiedAt)}
                        </div>
                      )}
                      {activity.result?.reasonCode && (
                        <div className="table-secondary">
                          {activity.result.reasonCode}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && pagination && pagination.total > 0 && (
        <div className="queue-pagination">
          <span>
            Showing {items.length} of{" "}
            {pagination.total.toLocaleString()} requests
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
              Page {pagination.page} of{" "}
              {Math.max(1, pagination.totalPages)}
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
