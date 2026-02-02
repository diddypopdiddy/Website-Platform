import React, { useEffect } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth";

export function BillingSuccessPage() {
  const auth = useAuth();

  useEffect(() => {
    void auth.refresh();
  }, [auth]);

  return (
    <section className="card">
      <h1>Checkout complete</h1>
      <p className="muted">We&apos;re syncing your subscription. If access is still inactive, refresh in a moment.</p>
      <p className="muted">Access: {auth.entitled ? "Active" : "Inactive"}</p>
      <div className="actions">
        <button className="button" onClick={() => void auth.refresh()}>
          Refresh status
        </button>
        <Link className="button button-secondary" to="/app">
          Go to dashboard
        </Link>
      </div>
    </section>
  );
}

