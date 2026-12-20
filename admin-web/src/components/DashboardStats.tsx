"use client";

import { useCallback, useEffect, useState } from "react";

type DashboardStatistics = {
  businesses: number;
  pendingMerchantAccounts: number;
  activeMerchantAccounts: number;
  verificationRequests: number;
};

const cards = [
  {
    key: "businesses",
    label: "Total businesses",
    description: "Registered businesses",
    icon: "building",
  },
  {
    key: "pendingMerchantAccounts",
    label: "Pending reviews",
    description: "Merchant accounts awaiting review",
    icon: "wallet",
  },
  {
    key: "activeMerchantAccounts",
    label: "Active accounts",
    description: "Verified merchant accounts",
    icon: "shield",
  },
  {
    key: "verificationRequests",
    label: "Verifications",
    description: "Payment verification requests",
    icon: "activity",
  },
] as const;

function CardIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    building: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M9 21V9h6v12M7 8h2m6 0h2m-10 4h2m6 0h2" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18m-5 5h.01M7 5V3h11" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.building}
    </svg>
  );
}

export default function DashboardStats() {
  const [stats, setStats] = useState<DashboardStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/dashboard-stats", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to load dashboard statistics.",
        );
      }

      const values = [
        result.businesses,
        result.pendingMerchantAccounts,
        result.activeMerchantAccounts,
        result.verificationRequests,
      ];

      if (!values.every(
        (value) => Number.isSafeInteger(value) && value >= 0,
      )) {
        throw new Error("The backend returned invalid statistics.");
      }

      setStats({
        businesses: result.businesses,
        pendingMerchantAccounts: result.pendingMerchantAccounts,
        activeMerchantAccounts: result.activeMerchantAccounts,
        verificationRequests: result.verificationRequests,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard statistics.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStats();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadStats]);

  return (
    <>
      <section className="stats-grid" aria-label="Platform statistics">
        {cards.map((card) => {
          const value = stats?.[card.key];

          return (
            <article className="stat-card" key={card.key}>
              <div className="stat-top">
                <span className="stat-label">{card.label}</span>
                <span className="stat-icon">
                  <CardIcon name={card.icon} />
                </span>
              </div>
              <div className="stat-value" aria-live="polite">
                {loading && stats === null
                  ? "..."
                  : value?.toLocaleString() ?? "N/A"}
              </div>
              <div className="stat-description">{card.description}</div>
            </article>
          );
        })}
      </section>

      {error && (
        <div className="stats-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadStats()}
            disabled={loading}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}
    </>
  );
}