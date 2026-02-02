import React, { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import type { ActivityContent, CourseContent, ScoreResult, SubmissionPayload } from "@aipf/core";

import { apiJson } from "../api";
import { useAuth } from "../auth";

type SubmissionResponse = {
  activityId: string;
  score: ScoreResult;
  progress: { completedActivityIds: string[] };
};

export function ActivityPage() {
  const auth = useAuth();
  const params = useParams();
  const slug = params.slug!;
  const activityId = params.activityId!;
  const nav = useNavigate();

  const [course, setCourse] = useState<CourseContent | null>(null);
  const [activity, setActivity] = useState<ActivityContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<SubmissionResponse | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const courseRes = await apiJson<CourseContent>(`/api/app/courses/${encodeURIComponent(slug)}`);
      const act = courseRes.modules.flatMap((m) => m.activities).find((a) => a.id === activityId) ?? null;
      if (!act) throw new Error("activity_not_found");
      setCourse(courseRes);
      setActivity(act);
    } catch (err: any) {
      setError(err?.data?.error || err?.message || "failed_to_load");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (!auth.entitled) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, activityId, auth.entitled]);

  const submit = async (payload: SubmissionPayload) => {
    setError(null);
    setResult(null);
    try {
      const res = await apiJson<SubmissionResponse>(
        `/api/app/courses/${encodeURIComponent(slug)}/activities/${encodeURIComponent(activityId)}/submission`,
        { method: "POST", body: JSON.stringify({ payload }) }
      );
      setResult(res);
    } catch (err: any) {
      setError(err?.data?.error || err?.message || "submit_failed");
    }
  };

  if (!auth.entitled) {
    return (
      <section className="card">
        <h1>Subscription required</h1>
        <p className="muted">This activity is available to subscribed users.</p>
        <div className="actions">
          <Link className="button" to="/app/billing">
            Subscribe
          </Link>
          <Link className="button button-secondary" to={`/app/course/${slug}`}>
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
            <h1>{activity?.title ?? "Activity"}</h1>
            <p className="muted">{course?.title}</p>
          </div>
          <div className="actions">
            <button className="button button-secondary" onClick={() => nav(-1)}>
              Back
            </button>
            <Link className="button button-secondary" to={`/app/course/${slug}`}>
              Course
            </Link>
          </div>
        </div>

        {loading ? <p className="muted">Loading...</p> : null}
        {error ? <p className="error">Error: {error}</p> : null}
      </section>

      {activity ? (
        <section className="card">
          <p className="muted">{activity.prompt}</p>
          <ActivityForm activity={activity} onSubmit={submit} />
          {result ? <ScoreCard result={result} /> : null}
        </section>
      ) : null}
    </div>
  );
}

function ActivityForm({ activity, onSubmit }: { activity: ActivityContent; onSubmit: (p: SubmissionPayload) => void }) {
  switch (activity.rubric.kind) {
    case "reflection":
      return <ReflectionForm activity={activity} onSubmit={onSubmit} />;
    case "quiz":
      return <QuizForm activity={activity} onSubmit={onSubmit} />;
    case "checklist":
      return <ChecklistForm activity={activity} onSubmit={onSubmit} />;
    case "upload":
      return <UploadPlaceholder activity={activity} onSubmit={onSubmit} />;
    default:
      return null;
  }
}

function ReflectionForm({ activity, onSubmit }: { activity: ActivityContent; onSubmit: (p: SubmissionPayload) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "reflection", text });
      }}
    >
      <label className="label">
        Your response
        <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} rows={8} required />
      </label>
      <button className="button">Submit</button>
    </form>
  );
}

function QuizForm({ activity, onSubmit }: { activity: ActivityContent; onSubmit: (p: SubmissionPayload) => void }) {
  const quiz = activity.rubric.kind === "quiz" ? activity.rubric : null;
  const [answers, setAnswers] = useState<Record<string, number>>({});

  if (!quiz) return null;

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "quiz", answers });
      }}
    >
      <div className="stack">
        {quiz.questions.map((q) => (
          <fieldset key={q.id} className="fieldset">
            <legend className="legend">{q.prompt}</legend>
            <div className="stack">
              {q.choices.map((choice, idx) => (
                <label key={idx} className="radio">
                  <input
                    type="radio"
                    name={q.id}
                    checked={answers[q.id] === idx}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: idx }))}
                    required
                  />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <button className="button">Submit</button>
    </form>
  );
}

function ChecklistForm({ activity, onSubmit }: { activity: ActivityContent; onSubmit: (p: SubmissionPayload) => void }) {
  const rubric = activity.rubric.kind === "checklist" ? activity.rubric : null;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const checkedItemIds = useMemo(() => Object.keys(checked).filter((k) => checked[k]), [checked]);

  if (!rubric) return null;

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: "checklist", checkedItemIds });
      }}
    >
      <p className="muted">Required items: {rubric.requiredItemIds.join(", ")}</p>
      <div className="stack">
        {rubric.requiredItemIds.map((id) => (
          <label key={id} className="radio">
            <input type="checkbox" checked={Boolean(checked[id])} onChange={(e) => setChecked((c) => ({ ...c, [id]: e.target.checked }))} />
            <span>{id}</span>
          </label>
        ))}
      </div>
      <button className="button">Submit</button>
    </form>
  );
}

function UploadPlaceholder({ onSubmit }: { activity: ActivityContent; onSubmit: (p: SubmissionPayload) => void }) {
  const [fileKey, setFileKey] = useState("");
  const [originalFilename, setOriginalFilename] = useState("");
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        // v1: file upload is not wired; this is a placeholder so the rubric can be exercised.
        onSubmit({ kind: "upload", fileKey, originalFilename });
      }}
    >
      <p className="muted">Upload activities are not wired in v1. This is a placeholder payload.</p>
      <label className="label">
        fileKey
        <input className="input" value={fileKey} onChange={(e) => setFileKey(e.target.value)} />
      </label>
      <label className="label">
        originalFilename
        <input className="input" value={originalFilename} onChange={(e) => setOriginalFilename(e.target.value)} />
      </label>
      <button className="button">Submit</button>
    </form>
  );
}

function ScoreCard({ result }: { result: SubmissionResponse }) {
  const passed = result.score.passed;
  return (
    <div className="card-inset">
      <h3>Result</h3>
      <p className={passed ? "success" : "error"}>
        {passed ? "Passed" : "Not passed"} • Score {result.score.scorePercent}%
      </p>
      {result.score.details ? (
        <pre className="pre">{JSON.stringify(result.score.details, null, 2)}</pre>
      ) : (
        <p className="muted">No details.</p>
      )}
    </div>
  );
}
