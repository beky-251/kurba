"use client";

import { useCallback, useEffect, useState } from "react";

type AuditActor = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  platformRole: string;
};

type AuditItem = {
  id: string;
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  businessId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: AuditActor | null;
};

type AuditResponse = {
  items: AuditItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type Filters = {
  action: string;
  businessId: string;
  actorUserId: string;
  from: string;
  to: string;
};

const emptyFilters: Filters = {
  action: "",
  businessId: "",
  actorUserId: "",
  from: "",
  to: "",
};

function validItem(item: AuditItem) {
  return (
    typeof item.id === "string" &&
    typeof item.actorUserId === "string" &&
    typeof item.action === "string" &&
    typeof item.targetType === "string" &&
    typeof item.createdAt === "string" &&
    (item.targetId === null || typeof item.targetId === "string") &&
    (item.businessId === null || typeof item.businessId === "string") &&
    (item.metadata === null ||
      (typeof item.metadata === "object" && !Array.isArray(item.metadata))) &&
    (item.actor === null ||
      (typeof item.actor === "object" &&
        typeof item.actor.email === "string" &&
        typeof item.actor.id === "string"))
  );
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function actorName(actor: AuditActor | null) {
  if (!actor) return "Unknown administrator";

  const name = [actor.firstName, actor.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return name || actor.email;
}

export default function AuditLogs() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] =
    useState<Filters>(emptyFilters);
  const [items, setItems] = useState<AuditItem[]>([]);
  const [pagination, setPagination] =
    useState<AuditResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (appliedFilters.action.trim()) {
        params.set("action", appliedFilters.action.trim());
      }

      if (appliedFilters.businessId.trim()) {
        params.set("businessId", appliedFilters.businessId.trim());
      }

      if (appliedFilters.actorUserId.trim()) {
        params.set("actorUserId", appliedFilters.actorUserId.trim());
      }

      if (appliedFilters.from && appliedFilters.to) {
        params.set(
          "from",
          new Date(`${appliedFilters.from}T00:00:00.000Z`).toISOString(),
        );
        params.set(
          "to",
          new Date(`${appliedFilters.to}T23:59:59.999Z`).toISOString(),
        );
      }

      const response = await fetch(
        `/api/admin/audit-logs?${params.toString()}`,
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
            : "Unable to retrieve audit logs.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.items.every(validItem) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.page) ||
        !Number.isSafeInteger(result.pagination.limit) ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error("The server returned an invalid audit log response.");
      }

      setItems(result.items);
      setPagination(result.pagination);
    } catch (loadError) {
      setItems([]);
      setPagination(null);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to retrieve audit logs.",
      );
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAuditLogs();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAuditLogs]);

  function updateFilter(field: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function applyFilters() {
    setFilterError("");

    if (Boolean(filters.from) !== Boolean(filters.to)) {
      setFilterError("Choose both a start date and an end date.");
      return;
    }

    if (filters.from && filters.to && filters.from > filters.to) {
      setFilterError("The start date must not be after the end date.");
      return;
    }

    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function resetFilters() {
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setFilterError("");
    setPage(1);
  }

  return (
    <section className="business-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">SECURITY AND ACCOUNTABILITY</div>
          <h2>Audit Trail</h2>
          <p>
            Review recorded administrative actions. Audit records are
            read-only.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadAuditLogs()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="business-directory-filters">
        <label className="audit-filter">
          <span>Action</span>
          <input
            className="audit-input"
            value={filters.action}
            maxLength={100}
            placeholder="e.g. PLAN_UPDATED"
            onChange={(event) => updateFilter("action", event.target.value)}
          />
        </label>

        <label className="audit-filter">
          <span>Business ID</span>
          <input
            className="audit-input"
            value={filters.businessId}
            placeholder="Business UUID"
            onChange={(event) =>
              updateFilter("businessId", event.target.value)
            }
          />
        </label>

        <label className="audit-filter">
          <span>Administrator ID</span>
          <input
            className="audit-input"
            value={filters.actorUserId}
            placeholder="User UUID"
            onChange={(event) =>
              updateFilter("actorUserId", event.target.value)
            }
          />
        </label>

        <label className="audit-filter">
          <span>From date</span>
          <input
            className="audit-input"
            type="date"
            value={filters.from}
            onChange={(event) => updateFilter("from", event.target.value)}
          />
        </label>

        <label className="audit-filter">
          <span>To date</span>
          <input
            className="audit-input"
            type="date"
            value={filters.to}
            onChange={(event) => updateFilter("to", event.target.value)}
          />
        </label>

        <div className="audit-filter-actions">
          <button
            type="button"
            className="filter-chip filter-selected"
            onClick={applyFilters}
            disabled={loading}
          >
            Apply filters
          </button>
          <button
            type="button"
            className="filter-chip"
            onClick={resetFilters}
            disabled={loading}
          >
            Reset
          </button>
        </div>
      </div>

      {filterError && (
        <div className="audit-filter-error" role="alert">
          {filterError}
        </div>
      )}

      <div className="users-directory-search">
        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} audit records`
            : "Administrative audit records"}
        </span>
        <span className="empty-note">
          Read-only | Live backend data
        </span>
      </div>

      <div className="table-wrapper">
        <table className="audit-table">
          <thead>
            <tr>
              <th>Date and time</th>
              <th>Administrator</th>
              <th>Action</th>
              <th>Target</th>
              <th>Business ID</th>
              <th>Audit metadata</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <strong>Loading audit records...</strong>
                    <p>Retrieving records from the KURBA backend.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <strong>Unable to load audit records</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadAuditLogs()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="empty-state">
                    <strong>
                      {Object.values(appliedFilters).some(Boolean)
                        ? "No matching audit records"
                        : "No audit records yet"}
                    </strong>
                    <p>
                      {Object.values(appliedFilters).some(Boolean)
                        ? "Try changing or clearing the filters."
                        : "Recorded administrative actions will appear here."}
                    </p>
                    <span className="empty-note">
                      No demonstration records are displayed.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{formatDate(item.createdAt)}</strong>
                    <div className="table-secondary">
                      {item.id}
                    </div>
                  </td>

                  <td>
                    <strong>{actorName(item.actor)}</strong>
                    <div className="table-secondary">
                      {item.actor?.email ?? item.actorUserId}
                    </div>
                    {item.actor?.platformRole && (
                      <div className="table-secondary">
                        {formatLabel(item.actor.platformRole)}
                      </div>
                    )}
                  </td>

                  <td>
                    <span className="audit-action-badge">
                      {formatLabel(item.action)}
                    </span>
                  </td>

                  <td>
                    <strong>{formatLabel(item.targetType)}</strong>
                    <div className="table-secondary audit-id">
                      {item.targetId ?? "No target ID"}
                    </div>
                  </td>

                  <td className="audit-id">
                    {item.businessId ?? "Platform-wide"}
                  </td>

                  <td>
                    {item.metadata &&
                    Object.keys(item.metadata).length > 0 ? (
                      <pre className="audit-metadata">
                        {JSON.stringify(item.metadata, null, 2)}
                      </pre>
                    ) : (
                      <span className="table-secondary">
                        No metadata
                      </span>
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
            Showing {items.length} of{" "}
            {pagination.total.toLocaleString()} records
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
