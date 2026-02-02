import React from "react";
import { Link } from "react-router-dom";

export function BillingCancelPage() {
  return (
    <section className="card">
      <h1>Checkout canceled</h1>
      <p className="muted">No changes were made. You can try again anytime.</p>
      <div className="actions">
        <Link className="button" to="/app/billing">
          Try again
        </Link>
        <Link className="button button-secondary" to="/app">
          Back to dashboard
        </Link>
      </div>
    </section>
  );
}

