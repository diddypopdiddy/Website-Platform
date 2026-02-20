import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { apiJson, getErrorMessage } from "../api";
import { useAuth } from "../auth";

type OrgMembership = {
  organization: {
    id: string;
    name: string;
    slug: string;
    status: "active" | "inactive";
    seatLimit: number;
    aiFeaturesEnabled: boolean;
    ownerUserId: string;
  };
  membership: {
    role: "admin" | "teacher";
    seatAssigned: boolean;
    isOwner: boolean;
  };
  hasSeatAccess: boolean;
};

type OrgMeResponse = {
  memberships: OrgMembership[];
  primaryMembership: OrgMembership | null;
};

type DashboardResponse = {
  organization: OrgMembership["organization"];
  seatUsage: {
    assigned: number;
    limit: number;
    available: number;
  };
  members: Array<{
    userId: string;
    email: string;
    role: "admin" | "teacher";
    seatAssigned: boolean;
    createdAt: string;
    isOwner: boolean;
  }>;
  invites: Array<{
    id: string;
    email: string;
    role: "admin" | "teacher";
    expiresAt: string;
    createdAt: string;
    expired: boolean;
  }>;
};

function formatDateTime(value: string) {
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return value;
  return new Date(t).toLocaleString();
}

export function DistrictAdminPage() {
  const auth = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<OrgMembership[]>([]);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgSeats, setOrgSeats] = useState("25");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"teacher" | "admin">("teacher");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [seatUpdatingUserId, setSeatUpdatingUserId] = useState<string | null>(null);
  const [updatingAiPolicy, setUpdatingAiPolicy] = useState(false);

  const adminMembership = useMemo(
    () => memberships.find((m) => m.membership.role === "admin") ?? null,
    [memberships]
  );

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiJson<OrgMeResponse>("/api/orgs/me");
      setMemberships(me.memberships);

      const admin = me.memberships.find((m) => m.membership.role === "admin") ?? null;
      if (!admin) {
        setDashboard(null);
        return;
      }

      const db = await apiJson<DashboardResponse>(`/api/orgs/${encodeURIComponent(admin.organization.id)}/admin/dashboard`);
      setDashboard(db);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't load district admin data right now."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createOrganization = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreatingOrg(true);
    setError(null);
    try {
      await apiJson<{ organization: { id: string } }>("/api/orgs", {
        method: "POST",
        body: JSON.stringify({
          name: orgName,
          seatLimit: Number(orgSeats)
        })
      });
      setOrgName("");
      setOrgSeats("25");
      await load();
      await auth.refresh();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't create the district workspace."));
    } finally {
      setCreatingOrg(false);
    }
  };

  const sendInvite = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dashboard) return;
    setSendingInvite(true);
    setError(null);
    try {
      const res = await apiJson<{ invite: { id: string; acceptUrl: string } }>(
        `/api/orgs/${encodeURIComponent(dashboard.organization.id)}/admin/invites`,
        {
          method: "POST",
          body: JSON.stringify({
            email: inviteEmail,
            role: inviteRole
          })
        }
      );
      setLastInviteLink(res.invite.acceptUrl);
      setInviteEmail("");
      setInviteRole("teacher");
      await load();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't send that invite right now."));
    } finally {
      setSendingInvite(false);
    }
  };

  const updateSeat = async (userId: string, seatAssigned: boolean) => {
    if (!dashboard) return;
    setSeatUpdatingUserId(userId);
    setError(null);
    try {
      await apiJson<{ ok: true }>(
        `/api/orgs/${encodeURIComponent(dashboard.organization.id)}/admin/members/${encodeURIComponent(userId)}/seat`,
        {
          method: "POST",
          body: JSON.stringify({ seatAssigned })
        }
      );
      await load();
      await auth.refresh();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't update that seat assignment."));
    } finally {
      setSeatUpdatingUserId(null);
    }
  };

  const updateAiPolicy = async (enabled: boolean) => {
    if (!dashboard) return;
    setUpdatingAiPolicy(true);
    setError(null);
    try {
      await apiJson<{ organization: { aiFeaturesEnabled: boolean } }>(
        `/api/orgs/${encodeURIComponent(dashboard.organization.id)}/admin/settings/ai-features`,
        {
          method: "POST",
          body: JSON.stringify({ enabled })
        }
      );
      await load();
      await auth.refresh();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "We couldn't update district AI policy."));
    } finally {
      setUpdatingAiPolicy(false);
    }
  };

  return (
    <div className="stack">
      <section className="card">
        <h1 className="page-title">District Admin</h1>
        <p className="page-meta">Manage teacher seats, invitations, and district AI policy.</p>
        {error ? <p className="error">{error}</p> : null}
        <div className="actions">
          <Link className="button button-secondary" to="/app">
            Back to dashboard
          </Link>
        </div>
      </section>

      {loading ? <section className="card"><p className="muted">Loading...</p></section> : null}

      {!loading && !adminMembership ? (
        <>
          <section className="card">
            <h2>Create District Workspace</h2>
            <p className="muted">Set up seat-based access for your district and invite teachers.</p>
            <form className="form" onSubmit={createOrganization}>
              <label className="label">
                District workspace name
                <input
                  className="input"
                  value={orgName}
                  onChange={(event) => setOrgName(event.target.value)}
                  placeholder="Example: Green Valley School District"
                  required
                />
              </label>
              <label className="label">
                Total seats
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={2000}
                  value={orgSeats}
                  onChange={(event) => setOrgSeats(event.target.value)}
                  required
                />
              </label>
              <button className="button" disabled={creatingOrg}>
                {creatingOrg ? "Creating..." : "Create workspace"}
              </button>
            </form>
          </section>

          {memberships.length > 0 ? (
            <section className="card">
              <h2>Your District Memberships</h2>
              <div className="list">
                {memberships.map((membership) => (
                  <div key={membership.organization.id} className="list-item">
                    <div className="list-item-title">{membership.organization.name}</div>
                    <div className="list-item-subtitle">
                      {membership.membership.role === "admin" ? "Admin" : "Teacher"} •{" "}
                      {membership.membership.seatAssigned ? "Seat assigned" : "No seat"}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {!loading && dashboard ? (
        <>
          <section className="card">
            <h2>{dashboard.organization.name}</h2>
            <p className="muted">
              Seats assigned {dashboard.seatUsage.assigned}/{dashboard.seatUsage.limit} • {dashboard.seatUsage.available} available
            </p>
            <div className="actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={updatingAiPolicy}
                onClick={() => void updateAiPolicy(!dashboard.organization.aiFeaturesEnabled)}
              >
                {updatingAiPolicy
                  ? "Updating..."
                  : dashboard.organization.aiFeaturesEnabled
                    ? "Turn AI features OFF"
                    : "Turn AI features ON"}
              </button>
            </div>
            <p className="muted">
              AI feature policy:{" "}
              <span className={`pill ${dashboard.organization.aiFeaturesEnabled ? "pill-success" : "pill-warning"}`}>
                {dashboard.organization.aiFeaturesEnabled ? "Enabled" : "Disabled"}
              </span>
            </p>
          </section>

          <section className="card">
            <h2>Invite Teachers</h2>
            <form className="form" onSubmit={sendInvite}>
              <label className="label">
                Email
                <input
                  className="input"
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  required
                />
              </label>
              <label className="label">
                Role
                <select
                  className="input"
                  value={inviteRole}
                  onChange={(event) => setInviteRole(event.target.value as "teacher" | "admin")}
                >
                  <option value="teacher">Teacher</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <button className="button" disabled={sendingInvite}>
                {sendingInvite ? "Sending..." : "Send invite"}
              </button>
            </form>
            {lastInviteLink ? (
              <div className="card-inset">
                <p className="muted">Share this invite link with the teacher:</p>
                <pre className="pre">{lastInviteLink}</pre>
              </div>
            ) : null}
          </section>

          <section className="card">
            <h2>Members</h2>
            {dashboard.members.length === 0 ? <p className="muted">No members yet.</p> : null}
            <div className="list">
              {dashboard.members.map((member) => (
                <div key={member.userId} className="list-item">
                  <div className="list-item-title">{member.email}</div>
                  <div className="list-item-subtitle">
                    {member.role === "admin" ? "Admin" : "Teacher"} • Joined {formatDateTime(member.createdAt)}
                  </div>
                  <div className="actions">
                    <span className={`pill ${member.seatAssigned ? "pill-success" : "pill-muted"}`}>
                      {member.seatAssigned ? "Seat assigned" : "Seat not assigned"}
                    </span>
                    {member.role !== "admin" ? (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={seatUpdatingUserId === member.userId}
                        onClick={() => void updateSeat(member.userId, !member.seatAssigned)}
                      >
                        {seatUpdatingUserId === member.userId
                          ? "Updating..."
                          : member.seatAssigned
                            ? "Remove seat"
                            : "Assign seat"}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>Pending Invites</h2>
            {dashboard.invites.length === 0 ? <p className="muted">No pending invites.</p> : null}
            <div className="list">
              {dashboard.invites.map((invite) => (
                <div key={invite.id} className="list-item">
                  <div className="list-item-title">{invite.email}</div>
                  <div className="list-item-subtitle">
                    {invite.role === "admin" ? "Admin" : "Teacher"} • Expires {formatDateTime(invite.expiresAt)}
                  </div>
                  {invite.expired ? <p className="muted">Expired</p> : null}
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
