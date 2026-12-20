"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Provider = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  countryCode: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  connectionCount: number;
  merchantAccountCount: number;
  transactionCount: number;
  integrationStatus: "NOT_CONFIGURED";
  automatedVerificationAvailable: false;
};


type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(date);
}

export default function ProvidersDirectory() {
  const [items, setItems] = useState<Provider[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProviders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/providers", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to retrieve providers.",
        );
      }

      if (
        !result ||
        !Array.isArray(result.items) ||
        !result.items.every(
          (provider: Provider) =>
            typeof provider.id === "string" &&
            typeof provider.name === "string" &&
            typeof provider.code === "string" &&
            typeof provider.isActive === "boolean" &&
            typeof provider.connectionCount === "number" &&
            typeof provider.merchantAccountCount === "number" &&
            typeof provider.transactionCount === "number" &&
            provider.integrationStatus === "NOT_CONFIGURED" &&
            provider.automatedVerificationAvailable === false,
        )
      ) {
        throw new Error("The server returned an invalid providers response.");
      }

      setItems(result.items);
    } catch (loadError) {
      setItems([]);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to retrieve providers.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProviders();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadProviders]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return items.filter((provider) => {
      const matchesStatus =
        status === "ALL" ||
        (status === "ACTIVE" && provider.isActive) ||
        (status === "INACTIVE" && !provider.isActive);

      const matchesSearch =
        !query ||
        [
          provider.name,
          provider.code,
          provider.countryCode,
          provider.description ?? "",
        ].some((value) => value.toLowerCase().includes(query));

      return matchesStatus && matchesSearch;
    });
  }, [items, search, status]);

  const activeCount = items.filter((provider) => provider.isActive).length;
  const inactiveCount = items.length - activeCount;

  return (
    <section className="business-directory-panel providers-directory-panel">
      <div className="business-directory-toolbar">
        <div>
          <div className="eyebrow">PAYMENT INFRASTRUCTURE</div>
          <h2>Registered Providers</h2>
          <p>
            Review provider availability, merchant connections, and integration
            readiness.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadProviders()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="business-directory-filters">
        {[
          { label: `All providers (${items.length})`, value: "ALL" as const },
          { label: `Active (${activeCount})`, value: "ACTIVE" as const },
          { label: `Inactive (${inactiveCount})`, value: "INACTIVE" as const },
        ].map((filter) => (
          <button
            type="button"
            key={filter.value}
            className={`filter-chip ${
              status === filter.value ? "filter-selected" : ""
            }`}
            onClick={() => setStatus(filter.value)}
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
          placeholder="Search provider, code or country..."
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search providers"
        />
        <span className="empty-note">
          {loading ? "Loading directory..." : `${filteredItems.length} providers`}
        </span>
      </div>

      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Provider</th>
              <th>Country</th>
              <th>Connections</th>
              <th>Merchant accounts</th>
              <th>Transactions</th>
              <th>Integration</th>
              <th>Provider status</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Loading providers...</strong>
                    <p>Retrieving registered payment providers.</p>
                  </div>
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>Unable to load providers</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void loadProviders()}
                    >
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : filteredItems.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="empty-state">
                    <strong>
                      {search.trim() || status !== "ALL"
                        ? "No matching providers"
                        : "No providers registered yet"}
                    </strong>
                    <p>
                      {search.trim() || status !== "ALL"
                        ? "Try changing your search or status filter."
                        : "Registered payment providers will appear here when configured."}
                    </p>
                    <span className="empty-note">
                      Live backend connection active
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredItems.map((provider) => (
                <tr key={provider.id}>
                  <td>
                    <strong>{provider.name}</strong>
                    <div className="table-secondary">{provider.code}</div>
                    {provider.description && (
                      <div className="table-secondary">
                        {provider.description}
                      </div>
                    )}
                  </td>

                  <td>{provider.countryCode}</td>

                  <td>{provider.connectionCount.toLocaleString()}</td>

                  <td>{provider.merchantAccountCount.toLocaleString()}</td>

                  <td>{provider.transactionCount.toLocaleString()}</td>

                  <td>
                    <span className="provider-integration-badge">
                      NOT CONFIGURED
                    </span>
                    <div className="table-secondary">
                      Automated verification unavailable
                    </div>
                  </td>

                  <td>
                    <span
                      className={`status-badge ${
                        provider.isActive ? "status-active" : "status-suspended"
                      }`}
                    >
                      {provider.isActive ? "Active" : "Inactive"}
                    </span>
                    <div className="table-secondary">
                      Updated {formatDate(provider.updatedAt)}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && (
        <div className="queue-pagination">
          <span>
            Showing {filteredItems.length} of {items.length} registered providers
          </span>
          <span className="empty-note">
            Provider directory · Read only
          </span>
        </div>
      )}
    </section>
  );
}
