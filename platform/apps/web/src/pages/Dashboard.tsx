import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import type { CourseCatalog, CourseContent } from "@aipf/core";

import { apiJson, getErrorMessage } from "../api";
import { useAuth } from "../auth";

type CoursesResponse = {
  courses: CourseCatalog["courses"];
};

type ProgressResponse = {
  courseId: string;
  courseVersion: string;
  progress: { completedActivityIds: string[]; updatedAt: string | null };
  submissions: Array<{
    activityId: string;
    scorePercent: number;
    passed: boolean;
    submittedAt: string;
    updatedAt: string;
  }>;
};

type CourseModule = CourseContent["modules"][number];
type DisplayModule = {
  id: string;
  title: string;
  summary: string;
  activities: CourseModule["activities"];
};

const MODULE_LAYOUT_GROUPS: Array<{ id: string; title: string; summary: string; sourceIds: string[] }> = [
  {
    id: "literacy",
    title: "AI Literacy",
    summary: "Understand what AI is (and isn't) so you can use it responsibly.",
    sourceIds: ["literacy"]
  },
  {
    id: "core_competencies",
    title: "AI Core Competencies",
    summary: "Build practical habits for prompting, privacy, verification, and ethics.",
    sourceIds: ["competencies", "competencies_sorting"]
  },
  {
    id: "modes",
    title: "AI Modes",
    summary: "Learn and apply mode selection and prompt craft in one condensed module.",
    sourceIds: ["modes_studio", "modes_workshop"]
  },
  {
    id: "production_spiral",
    title: "Production Spiral",
    summary: "Apply AI within a repeatable workflow from planning through reflection.",
    sourceIds: ["spiral_intro", "spiral_applying"]
  }
];

function formatActivityType(type: string): string {
  const words = type.replace(/_/g, " ").split(" ");
  return words
    .map((word) => (word ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word))
    .join(" ");
}

export function DashboardPage() {
  const auth = useAuth();
  const [course, setCourse] = useState<CourseContent | null>(null);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const submissionsByActivity = useMemo(() => {
    const map = new Map<string, ProgressResponse["submissions"][number]>();
    for (const s of progress?.submissions ?? []) map.set(s.activityId, s);
    return map;
  }, [progress]);

  const displayModules = useMemo<DisplayModule[]>(() => {
    if (!course) return [];
    const modulesById = new Map(course.modules.map((m) => [m.id, m]));
    const usedIds = new Set<string>();

    const grouped = MODULE_LAYOUT_GROUPS.map((group) => {
      const source = group.sourceIds
        .map((id) => modulesById.get(id))
        .filter((m): m is CourseModule => Boolean(m));
      if (source.length === 0) return null;
      source.forEach((m) => usedIds.add(m.id));
      return {
        id: group.id,
        title: group.title,
        summary: group.summary,
        activities: source.flatMap((m) => m.activities)
      };
    }).filter((m): m is DisplayModule => Boolean(m));

    const passthrough = course.modules
      .filter((m) => !usedIds.has(m.id))
      .map((m) => ({ id: m.id, title: m.title, summary: m.summary, activities: m.activities }));

    return [...grouped, ...passthrough];
  }, [course]);

  useEffect(() => {
    if (!auth.entitled) {
      setLoading(false);
      setCourse(null);
      setProgress(null);
      return;
    }

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const coursesRes = await apiJson<CoursesResponse>("/api/app/courses");
        const primary =
          coursesRes.courses.find((c) => c.slug === "ai-production-framework") ?? coursesRes.courses[0] ?? null;
        if (!primary) {
          setCourse(null);
          setProgress(null);
          return;
        }

        const [courseRes, progressRes] = await Promise.all([
          apiJson<CourseContent>(`/api/app/courses/${encodeURIComponent(primary.slug)}`),
          apiJson<ProgressResponse>(`/api/app/courses/${encodeURIComponent(primary.slug)}/progress`)
        ]);
        setCourse(courseRes);
        setProgress(progressRes);
      } catch (err: unknown) {
        setError(getErrorMessage(err, "We couldn't load your dashboard. Please refresh and try again."));
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [auth.entitled]);

  return (
    <div className="stack">
      <section className="card">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-meta">
          Signed in as {auth.user?.email} <span className={`pill ${auth.entitled ? "pill-success" : "pill-muted"}`}>{auth.entitled ? "Access active" : "Access inactive"}</span>
        </p>
        {auth.hasDistrictAccess ? <p className="muted">Access source: district seat assignment.</p> : null}
        <div className="actions">
          <Link className="button button-secondary" to="/app/billing">
            Manage access
          </Link>
          {auth.orgAccess?.membership.role === "admin" ? (
            <Link className="button button-secondary" to="/app/district">
              Open district admin
            </Link>
          ) : null}
          <button className="button button-secondary" onClick={() => void auth.logout()}>
            Log out
          </button>
        </div>
      </section>

      {!auth.entitled ? (
        <section className="card">
          <h2>Access required</h2>
          <p className="muted">Activate an individual subscription or get assigned a district seat to continue.</p>
          <div className="actions">
            <Link className="button" to="/app/billing">
              Subscribe
            </Link>
          </div>
          <p className="muted">If your district sent an invite link, open it while logged into the same email address.</p>
        </section>
      ) : null}

      {auth.entitled ? (
        <section className="card">
          <h2>Modules</h2>
          {loading ? <p className="muted">Loading...</p> : null}
          {error ? <p className="error">{error}</p> : null}
          {!loading && !error && !course ? <p className="muted">No course modules found.</p> : null}
          {!loading && course ? (
            <div className="modules-layout">
              {displayModules.map((m) => {
                return (
                  <article key={m.id} className="module-card">
                    <div className="module-card-head">
                      <h3>{m.title}</h3>
                    </div>
                    <p className="muted">{m.summary}</p>
                    <div className="list">
                      {m.activities.map((a) => {
                        const submission = submissionsByActivity.get(a.id);
                        const status = !submission ? "not_started" : submission.passed ? "complete" : "started";
                        return (
                          <Link key={a.id} className="list-item" to={`/app/course/${course.slug}/activity/${a.id}`}>
                            <div className="activity-title-row">
                              <div className="list-item-title">{a.title}</div>
                              <div className="activity-type">- {formatActivityType(a.type)}</div>
                            </div>
                            <div className="list-item-subtitle">
                              <span
                                className={`pill status-pill ${
                                  status === "complete" ? "pill-success" : status === "started" ? "pill-warning" : "pill-muted"
                                }`}
                              >
                                {status === "complete" ? "Complete" : status === "started" ? "Started" : "Not started"}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
