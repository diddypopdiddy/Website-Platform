import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import type { CourseContent } from "@aipf/core";

import { apiJson } from "../api";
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
    } catch (err: any) {
      setError(err?.data?.error || err?.message || "failed_to_load");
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
    } catch (err: any) {
      setCertError(err?.data?.error || err?.message || "certificate_failed");
    } finally {
      setIssuing(false);
    }
  };

  if (!auth.entitled) {
    return (
      <section className="card">
        <h1>Subscription required</h1>
        <p className="muted">This course is available to subscribed users.</p>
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
        <div className="row">
          <div>
            <h1>{course?.title ?? "Course"}</h1>
            <p className="muted">{course?.description}</p>
          </div>
          <div className="actions">
            <Link className="button button-secondary" to="/app">
              Back
            </Link>
          </div>
        </div>

        {loading ? <p className="muted">Loading...</p> : null}
        {error ? <p className="error">Error: {error}</p> : null}
      </section>

      <section className="card">
        <h2>Certificate</h2>
        {certificate ? (
          <div className="actions">
            <a className="button" href={`/api/app/certificates/${certificate.id}/download`} target="_blank" rel="noreferrer">
              Download PDF
            </a>
          </div>
        ) : (
          <div className="actions">
            <button className="button" disabled={issuing} onClick={() => void issueCertificate()}>
              {issuing ? "Checking..." : "Generate certificate"}
            </button>
          </div>
        )}
        {certError ? <p className="error">Error: {certError}</p> : null}
        <p className="muted">Certificate generation is gated by the course requirements.</p>
      </section>

      {course ? (
        <section className="card">
          <h2>Modules</h2>
          <div className="stack">
            {course.modules.map((m) => (
              <div key={m.id} className="module">
                <h3>{m.title}</h3>
                <p className="muted">{m.summary}</p>
                <div className="list">
                  {m.activities.map((a) => {
                    const completed = progress?.progress.completedActivityIds?.includes(a.id) ?? false;
                    const submission = submissionsByActivity.get(a.id);
                    return (
                      <Link key={a.id} className="list-item" to={`/app/course/${slug}/activity/${a.id}`}>
                        <div className="list-item-title">{a.title}</div>
                        <div className="list-item-subtitle">
                          {a.type.toUpperCase()} • {completed ? "Completed" : "Not started"}
                          {submission ? ` • Score ${submission.scorePercent}% (${submission.passed ? "Passed" : "Not passed"})` : ""}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
