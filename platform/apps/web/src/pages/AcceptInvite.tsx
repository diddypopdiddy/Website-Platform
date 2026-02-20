import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { apiJson, getErrorMessage } from "../api";
import { useAuth } from "../auth";

type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

type InviteDetailsResponse = {
  invite: {
    organizationId: string;
    organizationName: string;
    organizationSlug: string;
    email: string;
    role: "admin" | "teacher";
    expiresAt: string;
    status: InviteStatus;
  };
};

export function AcceptInvitePage() {
  const auth = useAuth();
  const params = useParams();
  const token = params.token || "";
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<InviteDetailsResponse["invite"] | null>(null);

  const loadInvite = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<InviteDetailsResponse>(`/api/orgs/invites/${encodeURIComponent(token)}`);
      setDetails(res.invite);
    } catch (err: unknown) {
      setDetails(null);
      setError(getErrorMessage(err, "We couldn't load this invite."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError("Invalid invite link.");
      return;
    }
    void loadInvite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const acceptInvite = async () => {
    if (!token) return;
    setAccepting(true);
    setError(null);
    try {
      await apiJson<{ ok: true }>(`/api/orgs/invites/${encodeURIComponent(token)}/accept`, {
        method: "POST",
        body: "{}"
      });
      await auth.refresh();
      setAccepted(true);
      await loadInvite();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't accept this invite."));
    } finally {
      setAccepting(false);
    }
  };

  return (
    <section className="card">
      <h1 className="page-title">District Invite</h1>
      {loading ? <p className="muted">Loading invite...</p> : null}
      {error ? <p className="error">{error}</p> : null}

      {!loading && details ? (
        <>
          <p className="page-meta">
            Workspace: <strong>{details.organizationName}</strong>
          </p>
          <p className="muted">
            This invite is for <strong>{details.email}</strong> as{" "}
            <strong>{details.role === "admin" ? "Admin" : "Teacher"}</strong>.
          </p>
          <p className="muted">Expires: {new Date(details.expiresAt).toLocaleString()}</p>
          <p className="muted">
            Status:{" "}
            <span
              className={`pill ${
                details.status === "pending"
                  ? "pill-warning"
                  : details.status === "accepted"
                    ? "pill-success"
                    : "pill-muted"
              }`}
            >
              {details.status}
            </span>
          </p>
        </>
      ) : null}

      <div className="actions">
        {!auth.user ? (
          <>
            <p className="muted">Log in with the invited email address to accept this district invite.</p>
            <Link className="button" to="/login" state={{ from: `/invite/${token}` }}>
              Log in
            </Link>
          </>
        ) : details?.status === "pending" && !accepted ? (
          <button className="button" disabled={accepting} onClick={() => void acceptInvite()}>
            {accepting ? "Accepting..." : "Accept invite"}
          </button>
        ) : null}
        <Link className="button button-secondary" to="/app">
          Go to dashboard
        </Link>
      </div>

      {accepted ? <p className="success">Invite accepted. Your district access is now active.</p> : null}
    </section>
  );
}
