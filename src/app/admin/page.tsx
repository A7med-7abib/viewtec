"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  adminTrashService,
  adminUsersService,
  ApiRequestError,
  emitToast,
  syncVoiceTranscriptToSavedRecord,
  TrashResourceType,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";
import { WORKSPACE_MODULES } from "@/lib/permissions";
import type { ModulePermissionLevel } from "@/types/api";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

const TRASH_TYPES: TrashResourceType[] = [
  "centers",
  "doctors",
  "products",
  "demos",
  "sales",
  "conferences",
  "users",
  "visits",
  "trips",
  "tasks",
  "opportunities",
];

function createDefaultModulePermissions(): Record<string, ModulePermissionLevel> {
  const map: Record<string, ModulePermissionLevel> = {};
  for (const mod of WORKSPACE_MODULES) {
    map[mod.key] = "view_and_edit";
  }
  return map;
}

export default function AdminPage() {
  const { user, lookups, backendOffline } = useAuth();
  const { consumePendingForSave } = useVoice();
  const { exporting, startExport } = useAsyncExport();
  const [activeTab, setActiveTab] = useState<"users" | "trash">("users");
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [apiRegions, setApiRegions] = useState<Array<Record<string, unknown>>>([]);
  const [trashType, setTrashType] = useState<TrashResourceType>("doctors");
  const [trashItems, setTrashItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  // Add / Edit User Modal State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formJobTitle, setFormJobTitle] = useState("");
  const [formRegionId, setFormRegionId] = useState("");
  const [formRole, setFormRole] = useState<"engineer" | "admin">("engineer");
  const [formStatus, setFormStatus] = useState<"active" | "disabled">("active");
  const [formPassword, setFormPassword] = useState("");
  const [formNotes, setFormNotes] = useState("");

  // Permissions Modal State
  const [permUser, setPermUser] = useState<Record<string, unknown> | null>(null);
  const [permModules, setPermModules] = useState<Record<string, ModulePermissionLevel>>(
    () => createDefaultModulePermissions()
  );
  const [permCanMarkPaid, setPermCanMarkPaid] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const regionOptions = useMemo(() => {
    const raw = (
      Array.isArray(lookups?.regions) && lookups.regions.length > 0
        ? lookups.regions
        : apiRegions
    ) as Array<Record<string, unknown>>;
    return raw
      .map((r) => ({
        id: String(r.id ?? ""),
        name: String(r.name ?? r.name_en ?? r.name_ar ?? ""),
      }))
      .filter((r) => r.id && r.name);
  }, [lookups?.regions, apiRegions]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminUsersService.list({ per_page: 50 });
      setUsers(res.data ?? []);
      const resRegions = (res as unknown as Record<string, unknown>).regions;
      if (Array.isArray(resRegions)) {
        setApiRegions(resRegions as Array<Record<string, unknown>>);
      }
    } catch (err) {
      if (err instanceof ApiRequestError && !err.isNetworkError) {
        emitToast("error", err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTrash = useCallback(async (type: TrashResourceType) => {
    setLoading(true);
    try {
      const res = await adminTrashService.list(type);
      setTrashItems(res.data ?? []);
    } catch (err) {
      if (err instanceof ApiRequestError && !err.isNetworkError) {
        emitToast("error", err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    let active = true;
    if (activeTab === "users") {
      adminUsersService
        .list({ per_page: 50 })
        .then((res) => {
          if (!active) return;
          setUsers(res.data ?? []);
          const resRegions = (res as unknown as Record<string, unknown>).regions;
          if (Array.isArray(resRegions)) {
            setApiRegions(resRegions as Array<Record<string, unknown>>);
          }
        })
        .catch((err) => {
          if (active && err instanceof ApiRequestError && !err.isNetworkError) {
            emitToast("error", err.message);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      adminTrashService
        .list(trashType)
        .then((res) => {
          if (active) setTrashItems(res.data ?? []);
        })
        .catch((err) => {
          if (active && err instanceof ApiRequestError && !err.isNetworkError) {
            emitToast("error", err.message);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, trashType, user?.role]);

  if (user && user.role !== "admin") {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">
          Admin access required. You do not have permission to view this page.
        </div>
      </div>
    );
  }

  const handleOpenAddUser = () => {
    setEditingUserId(null);
    setFormName("");
    setFormEmail("");
    setFormPhone("");
    setFormJobTitle("");
    setFormRegionId(regionOptions[0]?.id ?? "");
    setFormRole("engineer");
    setFormStatus("active");
    setFormPassword("");
    setFormNotes("");
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (u: Record<string, unknown>) => {
    const id = String(u.id ?? "");
    const regionObj = (u.region ?? null) as Record<string, unknown> | null;
    const rawRegionId = u.region_id ?? regionObj?.id ?? "";
    const isActive =
      u.status !== undefined
        ? String(u.status).toLowerCase() === "active"
        : u.is_active !== false;
    setEditingUserId(id);
    setFormName(String(u.name ?? ""));
    setFormEmail(String(u.email ?? ""));
    setFormPhone(String(u.phone ?? ""));
    setFormJobTitle(String(u.job_title ?? ""));
    setFormRegionId(rawRegionId ? String(rawRegionId) : regionOptions[0]?.id ?? "");
    setFormRole(String(u.role ?? "engineer") === "admin" ? "admin" : "engineer");
    setFormStatus(isActive ? "active" : "disabled");
    setFormPassword("");
    setFormNotes(String(u.notes ?? ""));
    setIsUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim()) return;

    const existingNotes = formNotes.trim();
    let savedId = editingUserId || "";

    const { transcriptionId, resolveTargetId, rejectTarget } = consumePendingForSave(
      "users.notes",
      async (transcript, tid) => {
        if (!savedId) return;
        const merged = existingNotes ? `${existingNotes}\n${transcript}` : transcript;
        await syncVoiceTranscriptToSavedRecord({
          recordId: savedId,
          transcript: merged,
          transcriptionId: tid,
          fetchRecord: (id) => adminUsersService.get(id),
          extractText: (data) => String(data.notes ?? ""),
          updateRecord: (id, finalText, voiceId) =>
            adminUsersService.update(id, {
              ...basePayload,
              notes: finalText,
              ...(voiceId
                ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                : {}),
            }),
          applyLocalUpdate: (id, finalText) => {
            setUsers((prev) =>
              prev.map((u) => (u.id === id ? { ...u, notes: finalText } : u))
            );
          },
        });
      },
      { targetType: "user", targetField: "notes" }
    );

    const basePayload: Record<string, unknown> = {
      name: formName.trim(),
      email: formEmail.trim(),
      phone: formPhone.trim() || null,
      job_title: formJobTitle.trim() || null,
      region_id: formRegionId ? Number(formRegionId) : null,
      role: formRole,
      status: formStatus,
      notes: existingNotes || null,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    try {
      if (editingUserId) {
        await adminUsersService.update(editingUserId, basePayload);
        resolveTargetId(editingUserId);
        emitToast("success", "Account updated.");
      } else {
        const res = await adminUsersService.create({
          ...basePayload,
          temporary_password: formPassword.trim() || "Password123!",
        });
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        emitToast("success", "Account created.");
      }
      setIsUserModalOpen(false);
      await loadUsers();
    } catch (err) {
      rejectTarget();
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to save account.");
    }
  };

  const handleDeleteUser = async (u: Record<string, unknown>) => {
    const id = String(u.id ?? "");
    const name = String(u.name ?? "this user");
    if (!confirm(`Remove account for ${name}?`)) return;
    try {
      await adminUsersService.remove(id);
      setUsers((prev) => prev.filter((item) => String(item.id) !== id));
      emitToast("success", "Account removed.");
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to remove account.");
    }
  };

  const handleOpenPermissions = async (u: Record<string, unknown>) => {
    setPermUser(u);
    const defaults = createDefaultModulePermissions();
    const rawPerms = (u.permissions ?? {}) as Record<string, unknown>;
    const rawMods = (rawPerms.modules ?? {}) as Record<string, ModulePermissionLevel>;
    setPermModules({ ...defaults, ...rawMods });
    setPermCanMarkPaid(rawPerms.can_mark_installments_paid === true);
    try {
      const res = await adminUsersService.get(String(u.id));
      const pObj = (res.data?.permissions ?? {}) as Record<string, unknown>;
      const mods = (pObj.modules ?? {}) as Record<string, ModulePermissionLevel>;
      setPermModules({ ...defaults, ...mods });
      setPermCanMarkPaid(pObj.can_mark_installments_paid === true);
    } catch {
      // Keep current permissions if detail fetch fails
    }
  };

  const handleSavePermissions = async () => {
    if (!permUser) return;
    const targetId = String(permUser.id);
    setSavingPerms(true);
    try {
      await adminUsersService.updatePermissions(targetId, {
        modules: permModules,
        can_mark_installments_paid: permCanMarkPaid,
      });
      setUsers((prev) =>
        prev.map((u) =>
          String(u.id) === targetId
            ? {
                ...u,
                permissions: {
                  modules: permModules,
                  can_mark_installments_paid: permCanMarkPaid,
                },
              }
            : u
        )
      );
      setPermUser(null);
      emitToast("success", "Permissions updated.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update permissions."
      );
    } finally {
      setSavingPerms(false);
    }
  };

  const handleToggleActive = async (id: string | number, isActive: boolean) => {
    try {
      if (isActive) {
        await adminUsersService.deactivate(id);
      } else {
        await adminUsersService.activate(id);
      }
      emitToast("success", `User ${isActive ? "disabled" : "activated"}.`);
      await loadUsers();
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Action failed.");
    }
  };

  const handleResendVerification = async (id: string | number) => {
    try {
      await adminUsersService.resendVerification(id);
      emitToast("success", "Verification email resent.");
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to resend.");
    }
  };

  const handleRestore = async (id: string | number) => {
    try {
      await adminTrashService.restore(trashType, id);
      emitToast("success", "Item restored successfully.");
      await loadTrash(trashType);
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Restore failed.");
    }
  };

  return (
    <div className="container-fluid py-4 px-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h1 className="h4 fw-bold mb-1">Admin Panel</h1>
          <p className="text-muted small mb-0">
            Manage team accounts, permissions, and restore deleted records
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn btn-sm ${activeTab === "users" ? "btn-success" : "btn-outline-secondary"}`}
            onClick={() => setActiveTab("users")}
          >
            Users
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === "trash" ? "btn-success" : "btn-outline-secondary"}`}
            onClick={() => setActiveTab("trash")}
          >
            Trash & Restore
          </button>
          {activeTab === "users" && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                disabled={exporting}
                onClick={() =>
                  void startExport(
                    () => adminUsersService.export(),
                    () =>
                      downloadCsvFile(
                        `ViewTec_Users_Export_${new Date().toISOString().slice(0, 10)}.csv`,
                        ["ID", "Name", "Email", "Role", "Phone", "Status"],
                        users.map((u) => [
                          String(u.id ?? ""),
                          String(u.name ?? ""),
                          String(u.email ?? ""),
                          String(u.role ?? ""),
                          String(u.phone ?? ""),
                          u.is_active === false ? "Inactive" : "Active",
                        ])
                      )
                  )
                }
              >
                {exporting ? "Exporting..." : "Export Users"}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={handleOpenAddUser}
              >
                + Add Engineer
              </button>
            </>
          )}
        </div>
      </div>

      {backendOffline && (
        <div className="alert alert-warning small">
          Backend is offline. Connect the API server to load live admin data.
        </div>
      )}

      {activeTab === "users" ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Region</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const id = String(u.id);
                    const active =
                      u.status !== undefined
                        ? String(u.status).toLowerCase() === "active"
                        : u.is_active !== false;
                    const regionObj = (u.region ?? null) as Record<string, unknown> | null;
                    const regionName = String(
                      u.region_name ?? regionObj?.name ?? regionObj?.name_en ?? "—"
                    );
                    return (
                      <tr key={id}>
                        <td className="fw-semibold">{String(u.name ?? "")}</td>
                        <td>{String(u.email ?? "")}</td>
                        <td>{regionName}</td>
                        <td className="text-capitalize">{String(u.role ?? "")}</td>
                        <td>
                          <span className={`badge ${active ? "bg-success" : "bg-secondary"}`}>
                            {active ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => void handleOpenPermissions(u)}
                            >
                              Permissions
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => handleOpenEditUser(u)}
                            >
                              Edit Account
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary"
                              onClick={() => void handleResendVerification(id)}
                            >
                              Resend Verification
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${active ? "btn-outline-warning" : "btn-outline-success"}`}
                              onClick={() => void handleToggleActive(id, active)}
                            >
                              {active ? "Disable" : "Activate"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() => void handleDeleteUser(u)}
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm p-3">
          <div className="d-flex align-items-center gap-2 mb-3">
            <label className="small fw-semibold mb-0">Resource Type:</label>
            <select
              className="form-select form-select-sm"
              style={{ maxWidth: 220 }}
              value={trashType}
              onChange={(e) => setTrashType(e.target.value as TrashResourceType)}
            >
              {TRASH_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>ID</th>
                  <th>Label / Name</th>
                  <th>Deleted At</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} className="text-center py-4 text-muted">
                      Loading trash...
                    </td>
                  </tr>
                ) : trashItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-4 text-muted">
                      No deleted {trashType} found.
                    </td>
                  </tr>
                ) : (
                  trashItems.map((item) => {
                    const id = String(item.id);
                    const label = String(
                      item.name ?? item.title ?? item.email ?? `${trashType} #${id}`
                    );
                    return (
                      <tr key={id}>
                        <td>{id}</td>
                        <td className="fw-semibold">{label}</td>
                        <td className="text-muted small">{String(item.deleted_at ?? "-")}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            onClick={() => void handleRestore(id)}
                          >
                            Restore
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ADD / EDIT ACCOUNT MODAL */}
      {isUserModalOpen && (
        <div
          className="modal d-block"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1200 }}
          onClick={() => setIsUserModalOpen(false)}
        >
          <div
            className="modal-dialog modal-dialog-centered modal-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  {editingUserId ? "Edit Account" : "Add Engineer"}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setIsUserModalOpen(false)}
                />
              </div>
              <form onSubmit={handleSaveUser}>
                <div className="modal-body d-flex flex-column gap-3">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Full Name *</label>
                      <input
                        type="text"
                        required
                        className="form-control"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Email *</label>
                      <input
                        type="email"
                        required
                        className="form-control"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Phone</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Job Title</label>
                      <input
                        type="text"
                        className="form-control"
                        value={formJobTitle}
                        onChange={(e) => setFormJobTitle(e.target.value)}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Region</label>
                      <select
                        className="form-select"
                        value={formRegionId}
                        onChange={(e) => setFormRegionId(e.target.value)}
                      >
                        <option value="">Select region...</option>
                        {regionOptions.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Role</label>
                      <select
                        className="form-select"
                        value={formRole}
                        onChange={(e) =>
                          setFormRole(e.target.value === "admin" ? "admin" : "engineer")
                        }
                      >
                        <option value="engineer">Engineer</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Account Status</label>
                      <select
                        className="form-select"
                        value={formStatus}
                        onChange={(e) =>
                          setFormStatus(e.target.value === "disabled" ? "disabled" : "active")
                        }
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                      </select>
                    </div>
                    {!editingUserId && (
                      <div className="col-12">
                        <label className="form-label small fw-semibold">
                          Temporary Password
                        </label>
                        <input
                          type="password"
                          className="form-control"
                          placeholder="Leave blank for Password123!"
                          value={formPassword}
                          onChange={(e) => setFormPassword(e.target.value)}
                        />
                      </div>
                    )}
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Notes</label>
                      <div className="position-relative">
                        <textarea
                          rows={2}
                          className="form-control"
                          value={formNotes}
                          onChange={(e) => setFormNotes(e.target.value)}
                        />
                        <VoiceRecorderButton
                          context="users.notes"
                          onTranscript={(t) =>
                            setFormNotes((prev) => (prev ? `${prev}\n${t}` : t))
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setIsUserModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-success">
                    {editingUserId ? "Update Account" : "Create Account"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* PERMISSIONS MODAL */}
      {permUser && (
        <div
          className="modal d-block"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1200 }}
          onClick={() => setPermUser(null)}
        >
          <div
            className="modal-dialog modal-dialog-centered modal-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-content border-0 shadow-lg">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold">
                    Permissions — {String(permUser.name ?? "")}
                  </h5>
                  <div className="text-muted small">{String(permUser.email ?? "")}</div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setPermUser(null)}
                />
              </div>
              <div className="modal-body d-flex flex-column gap-2">
                {WORKSPACE_MODULES.map((mod) => {
                  const val = permModules[mod.key] ?? "view_and_edit";
                  return (
                    <div
                      key={mod.key}
                      className="d-flex justify-content-between align-items-center p-2 border rounded"
                    >
                      <span className="fw-semibold small">{mod.label}</span>
                      <div className="btn-group btn-group-sm" role="group">
                        <button
                          type="button"
                          className={`btn ${
                            val === "view_only" ? "btn-warning" : "btn-outline-secondary"
                          }`}
                          onClick={() =>
                            setPermModules((prev) => ({ ...prev, [mod.key]: "view_only" }))
                          }
                        >
                          View Only
                        </button>
                        <button
                          type="button"
                          className={`btn ${
                            val === "view_and_edit" ? "btn-success" : "btn-outline-secondary"
                          }`}
                          onClick={() =>
                            setPermModules((prev) => ({
                              ...prev,
                              [mod.key]: "view_and_edit",
                            }))
                          }
                        >
                          View & Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="form-check form-switch mt-2">
                  <input
                    id="perm-can-mark-paid"
                    type="checkbox"
                    className="form-check-input"
                    checked={permCanMarkPaid}
                    onChange={(e) => setPermCanMarkPaid(e.target.checked)}
                  />
                  <label className="form-check-label small fw-semibold" htmlFor="perm-can-mark-paid">
                    Allow marking sales installments as paid
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setPermUser(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={savingPerms}
                  onClick={() => void handleSavePermissions()}
                >
                  {savingPerms ? "Saving..." : "Save permissions"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
