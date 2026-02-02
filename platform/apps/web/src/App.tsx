import React from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "./auth";
import { ActivityPage } from "./pages/Activity";
import { BillingCancelPage } from "./pages/BillingCancel";
import { BillingPage } from "./pages/Billing";
import { BillingSuccessPage } from "./pages/BillingSuccess";
import { CoursePage } from "./pages/Course";
import { DashboardPage } from "./pages/Dashboard";
import { LoginPage } from "./pages/Login";
import { SignupPage } from "./pages/Signup";

export function App() {
  return (
    <div className="container">
      <Header />
      <main className="main">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          <Route element={<RequireAuth />}>
            <Route path="/app" element={<DashboardPage />} />
            <Route path="/app/billing" element={<BillingPage />} />
            <Route path="/app/billing/success" element={<BillingSuccessPage />} />
            <Route path="/app/billing/cancel" element={<BillingCancelPage />} />
            <Route path="/app/course/:slug" element={<CoursePage />} />
            <Route path="/app/course/:slug/activity/:activityId" element={<ActivityPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Header() {
  const auth = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <header className="header">
      <Link className="brand" to="/">
        AI Production Framework
      </Link>
      <nav className="nav">
        {auth.loading ? null : auth.user ? (
          <>
            <Link to="/app">Dashboard</Link>
            <button
              className="link-button"
              onClick={() => {
                void auth.logout().then(() => nav("/"));
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            {loc.pathname !== "/login" ? <Link to="/login">Log in</Link> : null}
            {loc.pathname !== "/signup" ? <Link to="/signup">Sign up</Link> : null}
          </>
        )}
      </nav>
    </header>
  );
}

function Landing() {
  const auth = useAuth();
  if (auth.user) return <Navigate to="/app" replace />;

  return (
    <section className="card">
      <h1>Learning Platform</h1>
      <p className="muted">
        This is the interactive course platform (client + server) that powers the AI Production Framework.
      </p>
      <div className="actions">
        <Link className="button" to="/signup">
          Create account
        </Link>
        <Link className="button button-secondary" to="/login">
          Log in
        </Link>
      </div>
      <p className="muted">
        Want the marketing site? Open the repo root <code>index.html</code>.
      </p>
    </section>
  );
}

function RequireAuth() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.loading) return <p className="muted">Loading...</p>;
  if (!auth.user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <Outlet />;
}
