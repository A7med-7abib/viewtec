"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  adminTrashService,
  adminUsersService,
  ApiRequestError,
  emitToast,
  TrashResourceType,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";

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

export default function AdminPage() {
  const { user, backendOffline } = useAuth();
  const { exporting, startExport } = useAsyncExport();
  const [activeTab, setActiveTab] = useState<"users" | "trash">("users");
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [trashType, setTrashType] = useState<TrashResourceType>("doctors");
  const [trashItems, setTrashItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminUsersService.list({ per_page: 50 });
      setUsers(res.data ?? []);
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
          if (active) setUsers(res.data ?? []);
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

  const handleToggleActive = async (id: string | number, isActive: boolean) => {
    try {
      if (isActive) {
        await adminUsersService.deactivate(id);
      } else {
        await adminUsersService.activate(id);
      }
      emitToast("success", `User ${isActive ? "deactivated" : "activated"}.`);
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
          <p className="text-muted small mb-0">Manage team accounts and restore deleted records</p>
        </div>
        <div className="d-flex gap-2">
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
                  <th>Role</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4 text-muted">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-4 text-muted">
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
                    return (
                      <tr key={id}>
                        <td className="fw-semibold">{String(u.name ?? "")}</td>
                        <td>{String(u.email ?? "")}</td>
                        <td className="text-capitalize">{String(u.role ?? "")}</td>
                        <td>
                          <span className={`badge ${active ? "bg-success" : "bg-secondary"}`}>
                            {active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="text-end d-flex justify-content-end gap-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => void handleResendVerification(id)}
                          >
                            Resend Verification
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${active ? "btn-outline-danger" : "btn-outline-success"}`}
                            onClick={() => void handleToggleActive(id, active)}
                          >
                            {active ? "Deactivate" : "Activate"}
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
    </div>
  );
}
