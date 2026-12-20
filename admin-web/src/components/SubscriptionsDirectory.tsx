"use client";

import { useCallback, useEffect, useState } from "react";

type SubscriptionStatus =
  | "TRIALING"
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELED"
  | "EXPIRED";

type StatusFilter = "ALL" | SubscriptionStatus;

type Subscription = {
  id: string;
  businessId: string;
  planId: string;
  status: SubscriptionStatus;
  billingInterval: "MONTHLY" | "YEARLY";
  currency: string;
  amountMinor: string | null;
  trialStartAt: string | null;
  trialEndAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
  business: {
    id: string;
    name: string;
    slug: string;
    status: string;
  };
  plan: {
    id: string;
    code: string;
    name: string;
  };
  paymentCount: number;
};

type DirectoryResponse = {
  items: Subscription[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const filters: { label: string; value: StatusFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Trialing", value: "TRIALING" },
  { label: "Active", value: "ACTIVE" },
  { label: "Past due", value: "PAST_DUE" },
  { label: "Canceled", value: "CANCELED" },
  { label: "Expired", value: "EXPIRED" },
];

function formatDate(value: string | null) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(date);
}

function formatAmount(amountMinor: string | null, currency: string) {
  if (amountMinor === null) return "Not configured";

  try {
    const amount = BigInt(amountMinor);

    return `${currency} ${(Number(amount) / 100).toLocaleString("en", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  } catch {
    return "N/A";
  }
}

function label(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function validSubscription(item: Subscription) {
  return (
    typeof item.id === "string" &&
    typeof item.status === "string" &&
    typeof item.business?.name === "string" &&
    typeof item.plan?.name === "string" &&
    typeof item.currency === "string" &&
    typeof item.paymentCount === "number" &&
    (item.amountMinor === null ||
      (typeof item.amountMinor === "string" &&
        /^\d+$/.test(item.amountMinor)))
  );
}

export default function SubscriptionsDirectory() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Subscription[]>([]);
  const [pagination, setPagination] =
    useState<DirectoryResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSubscriptions = useCallback(async () => {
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
        `/api/admin/subscriptions?${params.toString()}`,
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
            : "Unable to retrieve subscriptions.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.items.every(validSubscription) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error(
          "The server returned an invalid subscriptions response.",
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
          : "Unable to retrieve subscriptions.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSubscriptions();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadSubscriptions]);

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
          <div className="eyebrow">REVENUE & BILLING</div>
          <h2>Subscriptions</h2>
          <p>
            Monitor business plans, subscription periods, and billing status.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadSubscriptions()}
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
          placeholder="Search business or plan..."
          value={search}
          maxLength={100}
          onChange={(event) => changeSearch(event.target.value)}
          aria-label="Search subscriptions by business or plan"
        />

        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} subscriptions`
            : "Subscription directory"}
        </span>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Business</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Billing</th>
              <th>Amount</th>
              <th>Trial ends</th>
              <th>Period ends</th>
              <th>Payments</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <strong>Loading subscriptions...</strong>
                    <p>Retrieving subscription records.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <strong>Unable to load subscriptions</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadSubscriptions()}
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
                        ? "No matching subscriptions"
                        : "No subscriptions recorded yet"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another business name or plan."
                        : "Business subscription records will appear here when created."}
                    </p>
                    <span className="empty-note">
                      Live backend connection active
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((subscription) => (
                <tr key={subscription.id}>
                  <td>
                    <strong>{subscription.business.name}</strong>
                    <div className="table-secondary">
                      {subscription.business.slug}
                    </div>
                  </td>

                  <td>
                    <strong>{subscription.plan.name}</strong>
                    <div className="table-secondary">
                      {subscription.plan.code}
                    </div>
                  </td>

                  <td>
                    <span
                      className={`status-badge status-${subscription.status.toLowerCase()}`}
                    >
                      {label(subscription.status)}
                    </span>

                    {subscription.cancelAtPeriodEnd && (
                      <div className="table-secondary">
                        Cancels at period end
                      </div>
                    )}
                  </td>

                  <td>{label(subscription.billingInterval)}</td>

                  <td>
                    {formatAmount(
                      subscription.amountMinor,
                      subscription.currency,
                    )}
                  </td>

                  <td>{formatDate(subscription.trialEndAt)}</td>

                  <td>{formatDate(subscription.currentPeriodEnd)}</td>

                  <td>{subscription.paymentCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && pagination && pagination.total > 0 && (
        <div className="queue-pagination">
          <span>
            Showing {items.length} of{" "}
            {pagination.total.toLocaleString()} subscriptions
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
