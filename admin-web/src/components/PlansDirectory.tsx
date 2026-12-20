"use client";

import { useCallback, useEffect, useState } from "react";

type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthlyMinor: string | null;
  priceYearlyMinor: string | null;
  currency: string;
  maxBranches: number | null;
  maxStaff: number | null;
  maxMonthlyVerifications: number | null;
  trialDays: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  subscriptionCount: number;
};

type PlanForm = {
  name: string;
  description: string;
  monthlyPrice: string;
  yearlyPrice: string;
  maxBranches: string;
  maxStaff: string;
  maxMonthlyVerifications: string;
  trialDays: string;
  isActive: boolean;
};

type DirectoryResponse = {
  items: Plan[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

function validPlan(item: Plan) {
  return (
    typeof item.id === "string" &&
    typeof item.code === "string" &&
    typeof item.name === "string" &&
    typeof item.currency === "string" &&
    typeof item.trialDays === "number" &&
    typeof item.isActive === "boolean" &&
    typeof item.subscriptionCount === "number" &&
    (item.description === null || typeof item.description === "string") &&
    (item.priceMonthlyMinor === null ||
      (typeof item.priceMonthlyMinor === "string" &&
        /^\d+$/.test(item.priceMonthlyMinor))) &&
    (item.priceYearlyMinor === null ||
      (typeof item.priceYearlyMinor === "string" &&
        /^\d+$/.test(item.priceYearlyMinor))) &&
    (item.maxBranches === null ||
      (Number.isSafeInteger(item.maxBranches) && item.maxBranches >= 0)) &&
    (item.maxStaff === null ||
      (Number.isSafeInteger(item.maxStaff) && item.maxStaff >= 0)) &&
    (item.maxMonthlyVerifications === null ||
      (Number.isSafeInteger(item.maxMonthlyVerifications) &&
        item.maxMonthlyVerifications >= 0))
  );
}

function formatPrice(amountMinor: string | null, currency: string) {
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

function formatLimit(value: number | null) {
  return value === null ? "Not configured" : value.toLocaleString("en");
}

function minorToInput(value: string | null) {
  if (value === null) return "";

  try {
    const amount = BigInt(value);
    const whole = amount / BigInt(100);
    const fraction = String(amount % BigInt(100)).padStart(2, "0");
    return `${whole}.${fraction}`;
  } catch {
    return "";
  }
}

function priceToMinor(value: string, label: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) return null;

  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(trimmed);

  if (!match) {
    throw new Error(`${label} must be a valid amount with up to 2 decimal places.`);
  }

  const whole = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const minor = whole * BigInt(100) + fraction;

  if (minor.toString().length > 15) {
    throw new Error(`${label} is too large.`);
  }

  return minor.toString();
}

function nullableLimit(value: string, label: string): number | null {
  const trimmed = value.trim();

  if (!trimmed) return null;

  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number or left blank.`);
  }

  const parsed = Number(trimmed);

  if (!Number.isSafeInteger(parsed) || parsed > 2147483647) {
    throw new Error(`${label} is outside the allowed range.`);
  }

  return parsed;
}

function createForm(plan: Plan): PlanForm {
  return {
    name: plan.name,
    description: plan.description ?? "",
    monthlyPrice: minorToInput(plan.priceMonthlyMinor),
    yearlyPrice: minorToInput(plan.priceYearlyMinor),
    maxBranches: plan.maxBranches === null ? "" : String(plan.maxBranches),
    maxStaff: plan.maxStaff === null ? "" : String(plan.maxStaff),
    maxMonthlyVerifications:
      plan.maxMonthlyVerifications === null
        ? ""
        : String(plan.maxMonthlyVerifications),
    trialDays: String(plan.trialDays),
    isActive: plan.isActive,
  };
}

export default function PlansDirectory() {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Plan[]>([]);
  const [pagination, setPagination] =
    useState<DirectoryResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [form, setForm] = useState<PlanForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (search.trim()) params.set("search", search.trim());

      const response = await fetch(
        `/api/admin/plans?${params.toString()}`,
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
            : "Unable to retrieve plans.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.items.every(validPlan) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.page) ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error("The server returned an invalid plans response.");
      }

      setItems(result.items);
      setPagination(result.pagination);
    } catch (loadError) {
      setItems([]);
      setPagination(null);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to retrieve plans.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPlans();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadPlans]);

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function openEditor(plan: Plan) {
    setEditingPlan(plan);
    setForm(createForm(plan));
    setEditError("");
  }

  function closeEditor() {
    if (saving) return;
    setEditingPlan(null);
    setForm(null);
    setEditError("");
  }

  function updateForm<K extends keyof PlanForm>(
    field: K,
    value: PlanForm[K],
  ) {
    setForm((current) =>
      current ? { ...current, [field]: value } : current,
    );
    setEditError("");
  }

  async function submitPlan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingPlan || !form) return;

    setEditError("");

    if (!form.name.trim()) {
      setEditError("Plan name is required.");
      return;
    }

    if (!Number.isInteger(Number(form.trialDays))) {
      setEditError("Trial duration must be a whole number.");
      return;
    }

    const trialDays = Number(form.trialDays);

    if (trialDays < 0 || trialDays > 365) {
      setEditError("Trial duration must be between 0 and 365 days.");
      return;
    }

    if (
      form.isActive &&
      !editingPlan.isActive &&
      !window.confirm(
        "Activate this plan only after its prices and usage limits have been approved. Continue?",
      )
    ) {
      return;
    }

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        priceMonthlyMinor: priceToMinor(form.monthlyPrice, "Monthly price"),
        priceYearlyMinor: priceToMinor(form.yearlyPrice, "Yearly price"),
        maxBranches: nullableLimit(form.maxBranches, "Branch limit"),
        maxStaff: nullableLimit(form.maxStaff, "Staff limit"),
        maxMonthlyVerifications: nullableLimit(
          form.maxMonthlyVerifications,
          "Monthly verification limit",
        ),
        trialDays,
        isActive: form.isActive,
      };

      if (
        form.isActive &&
        (payload.priceMonthlyMinor === null ||
          payload.priceYearlyMinor === null ||
          payload.maxBranches === null ||
          payload.maxStaff === null ||
          payload.maxMonthlyVerifications === null)
      ) {
        throw new Error(
          "An active plan requires monthly and yearly prices and all three usage limits.",
        );
      }

      setSaving(true);

      const response = await fetch(`/api/admin/plans/${editingPlan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        const message = Array.isArray(result?.message)
          ? result.message.join(" ")
          : typeof result?.message === "string"
            ? result.message
            : "Unable to save plan changes.";

        throw new Error(message);
      }

      setEditingPlan(null);
      setForm(null);
      setSaving(false);
      await loadPlans();
    } catch (saveError) {
      setEditError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save plan changes.",
      );
      setSaving(false);
    }
  }

  return (
    <section className="business-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">REVENUE & BILLING</div>
          <h2>Plans & Pricing</h2>
          <p>
            Review subscription pricing, usage limits, and plan availability.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadPlans()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="users-directory-search">
        <input
          type="search"
          className="search-field"
          placeholder="Search plans..."
          value={search}
          maxLength={100}
          onChange={(event) => changeSearch(event.target.value)}
          aria-label="Search plans"
        />

        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} plans`
            : "Plan directory"}
        </span>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Monthly</th>
              <th>Yearly</th>
              <th>Branches</th>
              <th>Staff</th>
              <th>Monthly verifications</th>
              <th>Trial</th>
              <th>Subscriptions</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10}>
                  <div className="empty-state">
                    <strong>Loading plans...</strong>
                    <p>Retrieving platform plan settings.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={10}>
                  <div className="empty-state">
                    <strong>Unable to load plans</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadPlans()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <div className="empty-state">
                    <strong>
                      {search.trim()
                        ? "No matching plans"
                        : "No plans configured yet"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another plan name, code, or description."
                        : "Plan pricing and usage limits will appear here once the platform plan catalog is configured."}
                    </p>
                    <span className="empty-note">
                      No pricing or limits have been assumed.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((plan) => (
                <tr key={plan.id}>
                  <td>
                    <strong>{plan.name}</strong>
                    <div className="table-secondary">{plan.code}</div>
                    {plan.description && (
                      <div className="table-secondary">
                        {plan.description}
                      </div>
                    )}
                  </td>

                  <td>{formatPrice(plan.priceMonthlyMinor, plan.currency)}</td>
                  <td>{formatPrice(plan.priceYearlyMinor, plan.currency)}</td>
                  <td>{formatLimit(plan.maxBranches)}</td>
                  <td>{formatLimit(plan.maxStaff)}</td>
                  <td>{formatLimit(plan.maxMonthlyVerifications)}</td>
                  <td>{plan.trialDays} days</td>
                  <td>{plan.subscriptionCount.toLocaleString()}</td>

                  <td>
                    <span
                      className={`status-badge ${
                        plan.isActive ? "status-active" : "status-inactive"
                      }`}
                    >
                      {plan.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => openEditor(plan)}
                    >
                      Edit
                    </button>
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
            Showing {items.length} of {pagination.total.toLocaleString()} plans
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

      {editingPlan && form && (
        <div
          className="review-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditor();
          }}
        >
          <section
            className="review-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-editor-title"
          >
            <div className="review-dialog-header">
              <div>
                <span className="review-eyebrow">PLAN CONFIGURATION</span>
                <h2 id="plan-editor-title">Edit plan</h2>
                <p>{editingPlan.code} · {editingPlan.subscriptionCount} subscriptions</p>
              </div>

              <button
                type="button"
                className="review-close"
                onClick={closeEditor}
                disabled={saving}
                aria-label="Close plan editor"
              >
                ×
              </button>
            </div>

            <form onSubmit={submitPlan}>
              <label className="review-field">
                <span>Plan name</span>
                <input
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  maxLength={100}
                  required
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Description</span>
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    updateForm("description", event.target.value)
                  }
                  maxLength={5000}
                  rows={3}
                  disabled={saving}
                />
                <small>{form.description.length}/5000 characters</small>
              </label>

              <div className="review-warning">
                Prices are entered in {editingPlan.currency}. Leave a price or
                limit blank only when it is not configured. A blank limit does
                not mean unlimited. Active plans require both prices and all
                three usage limits.
              </div>

              <label className="review-field">
                <span>Monthly price ({editingPlan.currency})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 299.00"
                  value={form.monthlyPrice}
                  onChange={(event) =>
                    updateForm("monthlyPrice", event.target.value)
                  }
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Yearly price ({editingPlan.currency})</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 2990.00"
                  value={form.yearlyPrice}
                  onChange={(event) =>
                    updateForm("yearlyPrice", event.target.value)
                  }
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Maximum branches</span>
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={form.maxBranches}
                  onChange={(event) =>
                    updateForm("maxBranches", event.target.value)
                  }
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Maximum staff</span>
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={form.maxStaff}
                  onChange={(event) =>
                    updateForm("maxStaff", event.target.value)
                  }
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Maximum monthly verifications</span>
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={form.maxMonthlyVerifications}
                  onChange={(event) =>
                    updateForm("maxMonthlyVerifications", event.target.value)
                  }
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Trial duration (days)</span>
                <input
                  type="number"
                  min="0"
                  max="365"
                  step="1"
                  value={form.trialDays}
                  onChange={(event) =>
                    updateForm("trialDays", event.target.value)
                  }
                  required
                  disabled={saving}
                />
              </label>

              <label className="review-field">
                <span>Plan availability</span>
                <select
                  value={form.isActive ? "active" : "inactive"}
                  onChange={(event) =>
                    updateForm("isActive", event.target.value === "active")
                  }
                  disabled={saving}
                >
                  <option value="inactive">Inactive</option>
                  <option value="active">Active</option>
                </select>
              </label>

              {editError && (
                <div className="review-error" role="alert">
                  {editError}
                </div>
              )}

              <div className="review-dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="review-submit"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
