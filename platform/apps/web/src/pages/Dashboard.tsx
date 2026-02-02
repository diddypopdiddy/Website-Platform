import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import type { CourseCatalog } from "@aipf/core";

import { apiJson } from "../api";
import { useAuth } from "../auth";

type CoursesResponse = {
  courses: CourseCatalog["courses"];
};

export function DashboardPage() {
  const auth = useAuth();
  const [courses, setCourses] = useState<CourseCatalog["courses"]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiJson<CoursesResponse>("/api/app/courses");
        setCourses(res.courses);
      } catch (err: any) {
        setError(err?.data?.error || err?.message || "failed_to_load");
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, []);

  return (
    <div className="stack">
      <section className="card">
        <h1>Dashboard</h1>
        <p className="muted">Signed in as {auth.user?.email}</p>
        <div className="actions">
          <Link className="button button-secondary" to="/app/billing">
            Manage access
          </Link>
          <button className="button button-secondary" onClick={() => void auth.logout()}>
            Log out
          </button>
        </div>
      </section>

      {!auth.entitled ? (
        <section className="card">
          <h2>Subscription required</h2>
          <p className="muted">You have an account, but don&apos;t have active paid access yet.</p>
          <Link className="button" to="/app/billing">
            Subscribe
          </Link>
        </section>
      ) : null}

      <section className="card">
        <h2>Courses</h2>
        {loading ? <p className="muted">Loading...</p> : null}
        {error ? <p className="error">Error: {error}</p> : null}
        <div className="list">
          {courses.map((c) => (
            <Link key={c.id} className="list-item" to={`/app/course/${c.slug}`}>
              <div className="list-item-title">{c.title}</div>
              <div className="list-item-subtitle">{c.description}</div>
            </Link>
          ))}
          {(!loading && courses.length === 0) ? <p className="muted">No courses found.</p> : null}
        </div>
      </section>
    </div>
  );
}

