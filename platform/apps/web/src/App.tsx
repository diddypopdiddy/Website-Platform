import React, { Suspense } from "react";
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "./auth";

const ActivityPage = React.lazy(() => import("./pages/Activity").then((module) => ({ default: module.ActivityPage })));
const AcceptInvitePage = React.lazy(() => import("./pages/AcceptInvite").then((module) => ({ default: module.AcceptInvitePage })));
const BillingCancelPage = React.lazy(() => import("./pages/BillingCancel").then((module) => ({ default: module.BillingCancelPage })));
const BillingPage = React.lazy(() => import("./pages/Billing").then((module) => ({ default: module.BillingPage })));
const BillingSuccessPage = React.lazy(() => import("./pages/BillingSuccess").then((module) => ({ default: module.BillingSuccessPage })));
const CoursePage = React.lazy(() => import("./pages/Course").then((module) => ({ default: module.CoursePage })));
const DashboardPage = React.lazy(() => import("./pages/Dashboard").then((module) => ({ default: module.DashboardPage })));
const DistrictAdminPage = React.lazy(() => import("./pages/DistrictAdmin").then((module) => ({ default: module.DistrictAdminPage })));
const LoginPage = React.lazy(() => import("./pages/Login").then((module) => ({ default: module.LoginPage })));
const SignupPage = React.lazy(() => import("./pages/Signup").then((module) => ({ default: module.SignupPage })));

export function App() {
  return (
    <div className="container">
      <Header />
      <main className="main">
        <Suspense fallback={<p className="muted">Loading...</p>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/invite/:token" element={<AcceptInvitePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            <Route element={<RequireAuth />}>
              <Route path="/app" element={<DashboardPage />} />
              <Route path="/app/billing" element={<BillingPage />} />
              <Route path="/app/billing/success" element={<BillingSuccessPage />} />
              <Route path="/app/billing/cancel" element={<BillingCancelPage />} />
              <Route path="/app/district" element={<DistrictAdminPage />} />
              <Route path="/app/course/:slug" element={<CoursePage />} />
              <Route path="/app/course/:slug/activity/:activityId" element={<ActivityPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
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
            <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/app">
              Dashboard
            </NavLink>
            {auth.orgAccess?.membership.role === "admin" ? (
              <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/app/district">
                District Admin
              </NavLink>
            ) : null}
            <button
              className="link-button nav-link"
              onClick={() => {
                void auth.logout().finally(() => nav("/"));
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            {loc.pathname !== "/login" ? (
              <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/login">
                Log in
              </NavLink>
            ) : null}
            {loc.pathname !== "/signup" ? (
              <NavLink className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} to="/signup">
                Sign up
              </NavLink>
            ) : null}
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
      <h1 className="page-title">AI Production Framework Learning Platform</h1>
      <p className="page-meta">
        Learn responsible, practical AI use through guided in-platform modules, interactive activities, and applied reflection.
      </p>
      <div className="card-inset">
        <h2>Guided Start</h2>
        <p className="muted">Outcome: build prompting, privacy, verification, ethics, and workflow habits you can apply immediately.</p>
        <p className="muted">Estimated time: 60-90 minutes for first completion.</p>
        <p className="muted">Recommended first click: create your account, then open the AI Literacy intro from the dashboard.</p>
        <p className="muted">Access options: individual subscription or district-assigned seat.</p>
      </div>
      <div className="actions">
        <Link className="button" to="/signup">
          Create account
        </Link>
        <Link className="button button-secondary" to="/login">
          Log in
        </Link>
      </div>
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
