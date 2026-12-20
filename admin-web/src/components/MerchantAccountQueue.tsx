"use client";

import { useCallback, useEffect, useState } from "react";

type AccountStatus = "PENDING" | "ACTIVE" | "REJECTED";
type ReviewAction = "APPROVE" | "REJECT";

type MerchantAccount = {
  id: string;
  accountName: string;
  maskedAccountNumber: string | null;
  currency: string;
  status: AccountStatus;
  createdAt: string;
  business: {
    name: string;
    slug: string;
    status: string;
  };
  branch: {
    name: string;
  } | null;
  provider: {
    name: string;
    code: string;
  };
};

type QueueResponse = {
  items: MerchantAccount[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const filters = [
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "ACTIVE" },
  { label: "Rejected", value: "REJECTED" },
] as const;

const evidenceTypes = [
  {
    value: "OFFICIAL_PROVIDER_CHANNEL",
    label: "Official provider channel",
  },
  {
    value: "IN_PERSON_PROVIDER_VERIFICATION",
    label: "In-person provider verification",
  },
  {
    value: "AUTHENTICATED_OFFICIAL_DOCUMENT",
    label: "Authenticated official document",
  },
];

const rejectionReasons = [
  { value: "ACCOUNT_DETAILS_UNVERIFIED", label: "Account details unverified" },
  { value: "PROVIDER_MISMATCH", label: "Provider mismatch" },
  { value: "INVALID_ACCOUNT_DETAILS", label: "Invalid account details" },
  { value: "OTHER", label: "Other" },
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

export default function MerchantAccountQueue() {
  const [status, setStatus] = useState<AccountStatus>("PENDING");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<MerchantAccount[]>([]);
  const [pagination, setPagination] =
    useState<QueueResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [reviewAccount, setReviewAccount] =
    useState<MerchantAccount | null>(null);
  const [reviewAction, setReviewAction] = useState<ReviewAction>("APPROVE");
  const [evidenceType, setEvidenceType] = useState(evidenceTypes[0].value);
  const [evidenceReference, setEvidenceReference] = useState("");
  const [reasonCode, setReasonCode] = useState(rejectionReasons[0].value);
  const [notes, setNotes] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/merchant-accounts?status=${status}&page=${page}&limit=20`,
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
            : "Unable to load merchant accounts.",
        );
      }

      if (
        !Array.isArray(result.items) ||
        !result.pagination ||
        typeof result.pagination.total !== "number"
      ) {
        throw new Error("The backend returned an unexpected response.");
      }

      setItems(result.items as MerchantAccount[]);
      setPagination(result.pagination as QueueResponse["pagination"]);
    } catch (cause) {
      setItems([]);
      setPagination(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load merchant accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAccounts();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAccounts]);

  function changeStatus(nextStatus: AccountStatus) {
    setStatus(nextStatus);
    setPage(1);
    setSearch("");
  }

  function openReview(account: MerchantAccount) {
    setReviewAccount(account);
    setReviewAction("APPROVE");
    setEvidenceType(evidenceTypes[0].value);
    setEvidenceReference("");
    setReasonCode(rejectionReasons[0].value);
    setNotes("");
    setReviewError("");
    setReviewSuccess("");
  }

  function closeReview() {
    if (reviewSubmitting) {
      return;
    }

    setReviewAccount(null);
    setReviewError("");
    setReviewSuccess("");
  }

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reviewAccount || reviewSubmitting) {
      return;
    }

    const reference = evidenceReference.trim();
    const cleanNotes = notes.trim();

    if (reviewAction === "APPROVE") {
      if (
        !reference ||
        reference.length > 500 ||
        !/^(?!.*\d{8})[A-Za-z0-9][A-Za-z0-9._:/-]{0,499}$/.test(reference)
      ) {
        setReviewError(
          "Enter a valid evidence reference. Do not use an account number or other sensitive personal information.",
        );
        return;
      }
    }

    if (cleanNotes.length > 1000) {
      setReviewError("Notes cannot exceed 1000 characters.");
      return;
    }

    setReviewSubmitting(true);
    setReviewError("");

    try {
      const payload: Record<string, string> = {
        action: reviewAction,
      };

      if (reviewAction === "APPROVE") {
        payload.evidenceType = evidenceType;
        payload.evidenceReference = reference;
      } else {
        payload.reasonCode = reasonCode;
      }

      if (cleanNotes) {
        payload.notes = cleanNotes;
      }

      const response = await fetch(
        `/api/admin/merchant-accounts/${reviewAccount.id}/review`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          cache: "no-store",
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "The merchant account review could not be completed.",
        );
      }

      setReviewSuccess(
        reviewAction === "APPROVE"
          ? "Merchant account approved successfully."
          : "Merchant account rejected successfully.",
      );

      setReviewAccount(null);
      await loadAccounts();
    } catch (cause) {
      setReviewError(
        cause instanceof Error
          ? cause.message
          : "The review service is temporarily unavailable.",
      );
    } finally {
      setReviewSubmitting(false);
    }
  }

  const filteredItems = items.filter((item) => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return true;
    }

    return [
      item.accountName,
      item.maskedAccountNumber ?? "",
      item.business.name,
      item.business.slug,
      item.provider.name,
      item.provider.code,
      item.branch?.name ?? "",
    ].some((value) => value.toLowerCase().includes(term));
  });

  return (
    <>
      <div className="filter-row">
        <label className="search-field">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <input
            type="search"
            aria-label="Search merchant accounts"
            placeholder="Search merchant accounts"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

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
          onClick={() => void loadAccounts()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {reviewSuccess && (
        <div className="review-success" role="status">
          {reviewSuccess}
          <button
            type="button"
            onClick={() => setReviewSuccess("")}
            aria-label="Dismiss success message"
          >
            ×
          </button>
        </div>
      )}

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>MERCHANT ACCOUNT</th>
              <th>BUSINESS</th>
              <th>PAYMENT PROVIDER</th>
              <th>SUBMITTED</th>
              <th>STATUS</th>
              {status === "PENDING" && <th>ACTION</th>}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={status === "PENDING" ? 6 : 5}>
                  <div className="empty-state">
                    <strong>Loading merchant accounts...</strong>
                    <p>Retrieving records from the KURBA backend.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={status === "PENDING" ? 6 : 5}>
                  <div className="empty-state">
                    <strong>Unable to load merchant accounts</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadAccounts()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : filteredItems.length === 0 ? (
              <tr>
                <td colSpan={status === "PENDING" ? 6 : 5}>
                  <div className="empty-state">
                    <strong>
                      {search
                        ? "No matching merchant accounts"
                        : "No merchant accounts found"}
                    </strong>
                    <p>
                      {search
                        ? "Try a different search term."
                        : `There are currently no ${status.toLowerCase()} merchant accounts in this queue.`}
                    </p>
                    {!search && (
                      <span className="empty-note">
                        Live backend connection active
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.accountName}</strong>
                    <div className="table-secondary">
                      {item.maskedAccountNumber ?? "Account number unavailable"}
                    </div>
                  </td>

                  <td>
                    <strong>{item.business.name}</strong>
                    <div className="table-secondary">
                      {item.branch?.name ?? item.business.slug}
                    </div>
                  </td>

                  <td>
                    <strong>{item.provider.name}</strong>
                    <div className="table-secondary">
                      {item.provider.code}
                    </div>
                  </td>

                  <td>{formatDate(item.createdAt)}</td>

                  <td>
                    <span
                      className={`status-badge status-${item.status.toLowerCase()}`}
                    >
                      {item.status === "ACTIVE"
                        ? "Approved"
                        : item.status === "REJECTED"
                          ? "Rejected"
                          : "Pending"}
                    </span>
                  </td>

                  {status === "PENDING" && (
                    <td>
                      <button
                        type="button"
                        className="review-button"
                        onClick={() => openReview(item)}
                      >
                        Review
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && pagination && pagination.total > 0 && (
        <div className="queue-pagination">
          <span>
            Showing {filteredItems.length} of {pagination.total} records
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

      {reviewAccount && (
        <div
          className="review-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeReview();
            }
          }}
        >
          <section
            className="review-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
          >
            <div className="review-dialog-header">
              <div>
                <span className="review-eyebrow">MERCHANT VERIFICATION</span>
                <h2 id="review-dialog-title">Review merchant account</h2>
                <p>
                  {reviewAccount.business.name} · {reviewAccount.provider.name}
                </p>
              </div>

              <button
                type="button"
                className="review-close"
                onClick={closeReview}
                disabled={reviewSubmitting}
                aria-label="Close review dialog"
              >
                ×
              </button>
            </div>

            <div className="review-account-summary">
              <strong>{reviewAccount.accountName}</strong>
              <span>
                {reviewAccount.maskedAccountNumber ?? "Account number unavailable"}
              </span>
            </div>

            <form onSubmit={submitReview}>
              <label className="review-field">
                <span>Review decision</span>
                <select
                  value={reviewAction}
                  onChange={(event) => {
                    setReviewAction(event.target.value as ReviewAction);
                    setReviewError("");
                  }}
                  disabled={reviewSubmitting}
                >
                  <option value="APPROVE">Approve account</option>
                  <option value="REJECT">Reject account</option>
                </select>
              </label>

              {reviewAction === "APPROVE" ? (
                <>
                  <div className="review-warning">
                    Approval requires independent verification through a
                    trusted provider channel or authenticated official
                    evidence. Screenshots and OCR alone are not sufficient.
                  </div>

                  <label className="review-field">
                    <span>Evidence type</span>
                    <select
                      value={evidenceType}
                      onChange={(event) => setEvidenceType(event.target.value)}
                      disabled={reviewSubmitting}
                    >
                      {evidenceTypes.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="review-field">
                    <span>Evidence reference</span>
                    <input
                      type="text"
                      value={evidenceReference}
                      onChange={(event) =>
                        setEvidenceReference(event.target.value)
                      }
                      maxLength={500}
                      placeholder="Enter an independently verified reference"
                      required
                      disabled={reviewSubmitting}
                    />
                    <small>
                      Do not enter account numbers, passwords, PINs, or other
                      sensitive personal information.
                    </small>
                  </label>
                </>
              ) : (
                <label className="review-field">
                  <span>Rejection reason</span>
                  <select
                    value={reasonCode}
                    onChange={(event) => setReasonCode(event.target.value)}
                    disabled={reviewSubmitting}
                  >
                    {rejectionReasons.map((reason) => (
                      <option key={reason.value} value={reason.value}>
                        {reason.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="review-field">
                <span>Review notes (optional)</span>
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Add internal review notes..."
                  disabled={reviewSubmitting}
                />
                <small>{notes.length}/1000 characters</small>
              </label>

              {reviewError && (
                <div className="review-error" role="alert">
                  {reviewError}
                </div>
              )}

              <div className="review-dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeReview}
                  disabled={reviewSubmitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="review-submit"
                  disabled={reviewSubmitting}
                >
                  {reviewSubmitting
                    ? "Submitting..."
                    : reviewAction === "APPROVE"
                      ? "Confirm approval"
                      : "Confirm rejection"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}