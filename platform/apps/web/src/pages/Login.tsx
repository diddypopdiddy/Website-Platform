import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { getErrorMessage } from "../api";
import { useAuth } from "../auth";

export function LoginPage() {
  const auth = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const showDemoLogin = import.meta.env.DEV;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nextPath =
    typeof (location.state as { from?: unknown } | null)?.from === "string"
      ? ((location.state as { from: string }).from || "/app")
      : "/app";

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await auth.login({ email, password });
      nav(nextPath, { replace: true });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't sign you in. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const onDemo = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await auth.demoLogin();
      nav(nextPath, { replace: true });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Demo sign-in is temporarily unavailable."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card">
      <h1 className="page-title">Log in</h1>
      <form className="form" onSubmit={onSubmit}>
        <label className="label">
          Email
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </label>
        <label className="label">
          Password
          <input
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
          />
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="button" disabled={submitting}>
          {submitting ? "Logging in..." : "Log in"}
        </button>
        {showDemoLogin ? (
          <button type="button" className="button button-secondary" onClick={onDemo} disabled={submitting}>
            Continue as Demo
          </button>
        ) : null}
      </form>
      <p className="page-meta">
        No account? <Link to="/signup" state={location.state}>Sign up</Link>
      </p>
    </section>
  );
}
