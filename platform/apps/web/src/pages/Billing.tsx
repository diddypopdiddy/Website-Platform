import React, { useState } from "react";
import { Link } from "react-router-dom";

import { apiJson } from "../api";
import { useAuth } from "../auth";

export function BillingPage() {
  const auth = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const startCheckout = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiJson<{ url: string | null }>("/api/billing/checkout", { method: "POST", body: "{}" });
      if (!res.url) throw new Error("missing_checkout_url");
      window.location.assign(res.url);
    } catch (err: any) {
      setError(err?.data?.error || err?.message || "checkout_failed");
      setLoading(false);
    }
  };

  return (
    <section className="card">
      <h1>Billing</h1>
      <p className="muted">Status: {auth.entitled ? "Active" : "Inactive"}</p>
      {error ? <p className="error">Error: {error}</p> : null}
      <div className="actions">
        <button className="button" onClick={() => void startCheckout()} disabled={loading}>
          {loading ? "Redirecting..." : "Subscribe via Stripe"}
        </button>
        <Link className="button button-secondary" to="/app">
          Back
        </Link>
      </div>
      <p className="muted">
        After checkout completes, Stripe will call the webhook and your access should flip to active automatically.
      </p>
    </section>
  );
}

