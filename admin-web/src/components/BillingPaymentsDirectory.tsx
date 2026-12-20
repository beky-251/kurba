"use client";

import { useCallback, useEffect, useState } from "react";

type PaymentStatus = "PENDING_REVIEW" | "CONFIRMED" | "REJECTED" | "REFUNDED";

type StatusFilter = "ALL" | PaymentStatus;

type BillingPayment = {
  id: string;
  subscriptionId: string;
  amountMinor: string;
  currency: string;
  method: "BANK_TRANSFER" | "TELEBIRR_MANUAL" | "CASH" | "OTHER";
  status: PaymentStatus;
  reference: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subscription: {
    id: string;
    status: string;
    billingInterval: string;
    currency: string;
    amountMinor: string | null;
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
  };
  reviewedBy: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
  } | null;
};

type DirectoryResponse = {
  items: BillingPayment[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const filters: { label: string; value: StatusFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Pending review", value: "PENDING_REVIEW" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Refunded", value: "REFUNDED" },
];

function formatDate(value: string | null) {
  if (!value) return "N/A";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatAmount(amountMinor: string, currency: string) {
  try {
    if (!/^\d+$/.test(amountMinor)) return "N/A";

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

function validPayment(item: BillingPayment) {
  return (
    typeof item.id === "string" &&
    typeof item.subscriptionId === "string" &&
    typeof item.amountMinor === "string" &&
    /^\d+$/.test(item.amountMinor) &&
    typeof item.currency === "string" &&
    typeof item.method === "string" &&
    ["BANK_TRANSFER", "TELEBIRR_MANUAL", "CASH", "OTHER"].includes(
      item.method,
    ) &&
    ["PENDING_REVIEW", "CONFIRMED", "REJECTED", "REFUNDED"].includes(
      item.status,
    ) &&
    typeof item.createdAt === "string" &&
    typeof item.subscription?.business?.name === "string" &&
    typeof item.subscription?.plan?.name === "string"
  );
}

export default function BillingPaymentsDirectory() {
  const [status, setStatus] = useState<StatusFilter>("PENDING_REVIEW");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<BillingPayment[]>([]);
  const [pagination, setPagination] = useState<
    DirectoryResponse["pagination"] | null
  >(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPayments = useCallback(async () => {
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
        `/api/admin/billing-payments?${params.toString()}`,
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
            : "Unable to retrieve billing payments.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.items.every(validPayment) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error(
          "The server returned an invalid billing payments response.",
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
          : "Unable to retrieve billing payments.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPayments();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadPayments]);

  function changeStatus(value: StatusFilter) {
    setStatus(value);
    setPage(1);
    setNotice("");
  }

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  async function reviewPayment(
    payment: BillingPayment,
    action: "CONFIRM" | "REJECT",
  ) {
    if (payment.status !== "PENDING_REVIEW" || reviewingId) return;

    let reasonCode: string | undefined;

    if (action === "CONFIRM") {
      const confirmed = window.confirm(
        `Confirm the internal review of this ${formatAmount(payment.amountMinor, payment.currency)} payment for ${payment.subscription.business.name}?\n\nOnly proceed after completing your required payment review. This action does not activate the subscription.`,
      );

      if (!confirmed) return;
    } else {
      const rejected = window.confirm(
        `Reject this billing payment for ${payment.subscription.business.name}?`,
      );

      if (!rejected) return;

      const suppliedReason = window.prompt(
        "Enter a rejection reason code (uppercase letters, numbers, underscores). You may leave it blank.",
      );

      if (suppliedReason === null) return;

      reasonCode = suppliedReason.trim();

      if (reasonCode && !/^[A-Z0-9_]{1,100}$/.test(reasonCode)) {
        setError(
          "Use only uppercase letters, numbers, and underscores in the reason code.",
        );
        return;
      }
    }

    setReviewingId(payment.id);
    setError("");
    setNotice("");

    try {
      const payload: Record<string, string> = { action };

      if (reasonCode) payload.reasonCode = reasonCode;

      const response = await fetch(
        `/api/admin/billing-payments/${payment.id}/review`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to complete the payment review.",
        );
      }

      setNotice(
        action === "CONFIRM"
          ? "Payment review confirmed. Subscription status was not changed."
          : "Payment review rejected.",
      );

      await loadPayments();
    } catch (reviewError) {
      setError(
        reviewError instanceof Error
          ? reviewError.message
          : "Unable to complete the payment review.",
      );
    } finally {
      setReviewingId("");
    }
  }

  return (
    <section className="business-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">REVENUE & BILLING</div>
          <h2>Billing Payments</h2>
          <p>
            Review merchant-submitted billing payment records and decisions.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadPayments()}
          disabled={loading || Boolean(reviewingId)}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="empty-note" role="note">
        Internal administrative review only. A confirmation is not independent
        provider verification or proof of settlement, and does not activate a
        subscription.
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
            disabled={Boolean(reviewingId)}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="users-directory-search">
        <input
          type="search"
          className="search-field"
          placeholder="Search business, plan, or payment reference..."
          value={search}
          maxLength={100}
          onChange={(event) => changeSearch(event.target.value)}
          aria-label="Search billing payments"
        />

        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} payments`
            : "Billing payment directory"}
        </span>
      </div>

      {notice && (
        <div className="empty-note" role="status">
          {notice}
        </div>
      )}

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Business / Plan</th>
              <th>Payment</th>
              <th>Method / Reference</th>
              <th>Status</th>
              <th>Submitted</th>
              <th>Reviewed</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Loading billing payments...</strong>
                    <p>Retrieving payment records.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Unable to load billing payments</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadPayments()}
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
                        ? "No matching billing payments"
                        : status === "PENDING_REVIEW"
                          ? "No payments awaiting review"
                          : "No billing payments recorded"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another business, plan, or payment reference."
                        : "Payment records will appear here when submitted by businesses."}
                    </p>
                    <span className="empty-note">
                      Live backend connection active
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <strong>{payment.subscription.business.name}</strong>
                    <div className="table-secondary">
                      {payment.subscription.business.slug}
                    </div>
                    <div className="table-secondary">
                      {payment.subscription.plan.name}
                    </div>
                  </td>

                  <td>
                    <strong>
                      {formatAmount(payment.amountMinor, payment.currency)}
                    </strong>
                    <div className="table-secondary">
                      {label(payment.subscription.billingInterval)}
                    </div>
                  </td>

                  <td>
                    <strong>{label(payment.method)}</strong>
                    <div className="table-secondary">
                      {payment.reference || "No reference supplied"}
                    </div>
                  </td>

                  <td>
                    <span
                      className={`status-badge status-${payment.status.toLowerCase()}`}
                    >
                      {label(payment.status)}
                    </span>
                    <div className="table-secondary">
                      Subscription: {label(payment.subscription.status)}
                    </div>
                  </td>

                  <td>{formatDate(payment.createdAt)}</td>

                  <td>
                    {formatDate(payment.reviewedAt)}
                    {payment.reviewedBy && (
                      <div className="table-secondary">
                        {payment.reviewedBy.email}
                      </div>
                    )}
                  </td>

                  <td>
                    {payment.status === "PENDING_REVIEW" ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={Boolean(reviewingId)}
                          onClick={() => void reviewPayment(payment, "CONFIRM")}
                        >
                          {reviewingId === payment.id
                            ? "Processing..."
                            : "Confirm"}
                        </button>

                        <button
                          type="button"
                          className="secondary-button"
                          disabled={Boolean(reviewingId)}
                          onClick={() => void reviewPayment(payment, "REJECT")}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="empty-note">Review completed</span>
                    )}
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
            Showing {items.length} of {pagination.total.toLocaleString()}{" "}
            payments
          </span>

          <div>
            <button
              type="button"
              className="filter-chip"
              disabled={page <= 1 || Boolean(reviewingId)}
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
              disabled={page >= pagination.totalPages || Boolean(reviewingId)}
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
