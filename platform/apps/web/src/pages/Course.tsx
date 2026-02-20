import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { evaluateCertificateEligibility, type ActivityResult, type CourseContent } from "@aipf/core";

import { apiJson, getErrorMessage } from "../api";
import { useAuth } from "../auth";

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

type CertificateResponse = { certificate: { id: string; issuedAt: string } | null };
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

export function CoursePage() {
  const auth = useAuth();
  const params = useParams();
  const slug = params.slug!;

  const [course, setCourse] = useState<CourseContent | null>(null);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [certificate, setCertificate] = useState<CertificateResponse["certificate"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [certError, setCertError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);

  const submissionsByActivity = useMemo(() => {
    const map = new Map<string, ProgressResponse["submissions"][number]>();
    for (const s of progress?.submissions ?? []) map.set(s.activityId, s);
    return map;
  }, [progress]);

  const certificateReadiness = useMemo(() => {
    if (!course || !progress) return null;

    const results: ActivityResult[] = course.modules.flatMap((module) =>
      module.activities.map((activity) => {
        const submission = submissionsByActivity.get(activity.id);
        return {
          activityId: activity.id,
          submitted: Boolean(submission),
          passed: submission?.passed ?? false,
          scorePercent: submission?.scorePercent ?? 0
        };
      })
    );

    return evaluateCertificateEligibility(course, results);
  }, [course, progress, submissionsByActivity]);

  const missingRequiredTitles = useMemo(() => {
    if (!course || !certificateReadiness) return [];
    const titleById = new Map(
      course.modules.flatMap((module) => module.activities.map((activity) => [activity.id, activity.title] as const))
    );
    return certificateReadiness.missingRequiredActivityIds.map((id) => titleById.get(id) ?? id);
  }, [course, certificateReadiness]);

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

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [courseRes, progressRes, certRes] = await Promise.all([
        apiJson<CourseContent>(`/api/app/courses/${encodeURIComponent(slug)}`),
        apiJson<ProgressResponse>(`/api/app/courses/${encodeURIComponent(slug)}/progress`),
        apiJson<CertificateResponse>(`/api/app/courses/${encodeURIComponent(slug)}/certificate`)
      ]);
      setCourse(courseRes);
      setProgress(progressRes);
      setCertificate(certRes.certificate);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't load this course. Please refresh and try again."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!auth.entitled) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, auth.entitled]);

  const issueCertificate = async () => {
    setCertError(null);
    setIssuing(true);
    try {
      const res = await apiJson<{ certificate: { id: string; issuedAt: string } }>(
        `/api/app/courses/${encodeURIComponent(slug)}/certificate`,
        { method: "POST", body: "{}" }
      );
      setCertificate(res.certificate);
    } catch (err: unknown) {
      setCertError(getErrorMessage(err, "We couldn't process certificate readiness right now. Please try again."));
    } finally {
      setIssuing(false);
    }
  };

  if (!auth.entitled) {
    return (
      <section className="card">
        <h1>Access required</h1>
        <p className="muted">This course is available to active subscribers and district-assigned teacher seats.</p>
        <div className="actions">
          <Link className="button" to="/app/billing">
            Subscribe
          </Link>
          <Link className="button button-secondary" to="/app">
            Back
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="row page-header">
          <div>
            <h1 className="page-title">{course?.title ?? "Course"}</h1>
            <p className="page-meta">{course?.description}</p>
          </div>
          <div className="actions">
            <Link className="button button-secondary" to="/app">
              Back
            </Link>
          </div>
        </div>

        {loading ? <p className="muted">Loading...</p> : null}
        {error ? <p className="error">{error}</p> : null}
      </section>

      <section className="card">
        <h2>Certificate</h2>
        {certificateReadiness ? (
          <div className="card-inset">
            <p className="muted">
              Completion {certificateReadiness.completionPercent}% / {course?.certificateRequirements.minCompletionPercent ?? 100}%
            </p>
            <p className="muted">
              Average score {certificateReadiness.averageScore}% / {course?.certificateRequirements.minAverageScore ?? 0}%
            </p>
            {missingRequiredTitles.length > 0 ? (
              <p className="muted">Still required: {missingRequiredTitles.join(", ")}</p>
            ) : (
              <p className="muted">Required activities complete.</p>
            )}
          </div>
        ) : null}
        {certificate ? (
          <div className="actions">
            <a className="button" href={`/api/app/certificates/${certificate.id}/download`} target="_blank" rel="noreferrer">
              Download PDF
            </a>
          </div>
        ) : (
          <div className="actions">
            <button
              className="button"
              disabled={issuing || Boolean(certificateReadiness && !certificateReadiness.eligible)}
              onClick={() => void issueCertificate()}
            >
              {issuing ? "Checking..." : "Generate certificate"}
            </button>
          </div>
        )}
        {certError ? <p className="error">{certError}</p> : null}
        <p className="muted">Certificate generation is gated by the course requirements.</p>
      </section>

      {course ? (
        <section className="card">
          <h2>Modules</h2>
          <div className="modules-layout">
            {displayModules.map((m) => {
              const completed = m.activities.filter((a) => submissionsByActivity.get(a.id)?.passed).length;
              const total = m.activities.length;
              const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;
              return (
                <article key={m.id} className="module-card">
                  <div className="module-card-head">
                    <h3>{m.title}</h3>
                    <p className="module-nav-meta">{completed}/{total} complete</p>
                    <div className="module-progress" aria-hidden="true">
                      <span style={{ width: `${progressPercent}%` }} />
                    </div>
                  </div>
                  <p className="muted">{m.summary}</p>
                  <div className="list">
                    {m.activities.map((a) => {
                      const submission = submissionsByActivity.get(a.id);
                      const passed = submission?.passed ?? false;
                      const status = passed ? "Completed" : submission ? "Needs retry" : "Not started";
                      return (
                        <Link key={a.id} className="list-item" to={`/app/course/${slug}/activity/${a.id}`}>
                          <div className="activity-title-row">
                            <div className="list-item-title">{a.title}</div>
                            <div className="activity-type">- {formatActivityType(a.type)}</div>
                          </div>
                          <div className="list-item-subtitle">
                            <span
                              className={`pill status-pill ${
                                passed ? "pill-success" : submission ? "pill-warning" : "pill-muted"
                              }`}
                            >
                              {status}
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
        </section>
      ) : null}
    </div>
  );
}
