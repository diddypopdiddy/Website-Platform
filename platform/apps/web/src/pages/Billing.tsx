import React, { useState } from "react";
import { Link } from "react-router-dom";

import { apiJson, getErrorMessage } from "../api";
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
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not start checkout. Please try again."));
      setLoading(false);
    }
  };

  return (
    <section className="card">
      <h1 className="page-title">Billing</h1>
      <p className="page-meta">
        Status: <span className={`pill ${auth.entitled ? "pill-success" : "pill-muted"}`}>{auth.entitled ? "Active" : "Inactive"}</span>
      </p>
      {auth.hasDistrictAccess ? (
        <p className="muted">
          Your access is currently provided by a district seat. Individual billing is optional unless you need personal access.
        </p>
      ) : null}
      <div className="card-inset">
        <h2>Plan details</h2>
        <p className="muted">Includes full module access, interactive activities, progress tracking, and certificate eligibility.</p>
        <p className="muted">Pricing and promo details are shown in secure Stripe checkout before you confirm payment.</p>
        <p className="muted">Renewal and cancellation terms are shown in checkout so you can confirm exactly what you are purchasing.</p>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="actions">
        <button className="button" onClick={() => void startCheckout()} disabled={loading}>
          {loading ? "Redirecting..." : "Subscribe via Stripe"}
        </button>
        <Link className="button button-secondary" to="/app">
          Back
        </Link>
      </div>
      <p className="muted">
        After checkout completes, access usually activates automatically within a few seconds.
      </p>
    </section>
  );
}
