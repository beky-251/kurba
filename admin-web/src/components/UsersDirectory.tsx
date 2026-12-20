"use client";

import { useCallback, useEffect, useState } from "react";

type UserStatus = "ACTIVE" | "INVITED" | "SUSPENDED";
type StatusFilter = "ALL" | UserStatus;

type Membership = {
  id: string;
  role: string;
  status: string;
  joinedAt: string | null;
  business: {
    id: string;
    name: string;
    slug: string;
    status: string;
  };
};

type PlatformUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  platformRole: string;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  memberships: Membership[];
};

type DirectoryResponse = {
  items: PlatformUser[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const filters: { label: string; value: StatusFilter }[] = [
  { label: "All users", value: "ALL" },
  { label: "Active", value: "ACTIVE" },
  { label: "Invited", value: "INVITED" },
  { label: "Suspended", value: "SUSPENDED" },
];

function formatDate(value: string | null) {
  if (!value) return "Never";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(date);
}

function displayName(user: PlatformUser) {
  const name = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return name || "Unnamed user";
}

function label(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function UsersDirectory() {
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<PlatformUser[]>([]);
  const [pagination, setPagination] =
    useState<DirectoryResponse["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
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
        `/api/admin/users?${params.toString()}`,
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
            : "Unable to retrieve users.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.pagination ||
        !Number.isSafeInteger(result.pagination.total) ||
        !Number.isSafeInteger(result.pagination.totalPages)
      ) {
        throw new Error("The server returned an invalid users response.");
      }

      setItems(result.items);
      setPagination(result.pagination);
    } catch (loadError) {
      setItems([]);
      setPagination(null);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to retrieve users.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  function changeStatus(value: StatusFilter) {
    setStatus(value);
    setPage(1);
  }

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  return (
    <section className="business-directory-panel users-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">PLATFORM ACCESS</div>
          <h2>Users & Staff</h2>
          <p>View registered users and their business memberships.</p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadUsers()}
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
          placeholder="Search name, email or phone..."
          value={search}
          maxLength={100}
          onChange={(event) => changeSearch(event.target.value)}
          aria-label="Search users"
        />
        <span className="empty-note">
          {pagination
            ? `${pagination.total.toLocaleString()} users`
            : "Platform directory"}
        </span>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Phone</th>
              <th>Platform role</th>
              <th>Business memberships</th>
              <th>Last login</th>
              <th>Registered</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Loading users...</strong>
                    <p>Retrieving the platform user directory.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Unable to load users</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadUsers()}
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
                        ? "No matching users"
                        : "No users registered yet"}
                    </strong>
                    <p>
                      {search.trim()
                        ? "Try another name, email address or phone number."
                        : "Registered platform users will appear here."}
                    </p>
                    <span className="empty-note">
                      Live backend connection active
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((user) => (
                <tr key={user.id}>
                  <td>
                    <strong>{displayName(user)}</strong>
                    <div className="table-secondary">{user.email}</div>
                    {user.emailVerifiedAt ? (
                      <span className="users-verified">Email verified</span>
                    ) : (
                      <span className="table-secondary">
                        Email not verified
                      </span>
                    )}
                  </td>

                  <td>{user.phone || "N/A"}</td>

                  <td>
                    <span className="users-role-badge">
                      {label(user.platformRole)}
                    </span>
                  </td>

                  <td>
                    {user.memberships.length === 0 ? (
                      <span className="table-secondary">No memberships</span>
                    ) : (
                      <div className="users-memberships">
                        {user.memberships.map((membership) => (
                          <div
                            className="users-membership"
                            key={membership.id}
                          >
                            <strong>{membership.business.name}</strong>
                            <span>
                              {label(membership.role)} ·{" "}
                              {label(membership.status)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>

                  <td>{formatDate(user.lastLoginAt)}</td>
                  <td>{formatDate(user.createdAt)}</td>

                  <td>
                    <span
                      className={`status-badge status-${user.status.toLowerCase()}`}
                    >
                      {label(user.status)}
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
            Showing {items.length} of {pagination.total.toLocaleString()} users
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