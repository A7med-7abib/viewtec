"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faCheck,
  faChevronDown,
  faCircleCheck,
  faClock,
  faEnvelope,
  faEye,
  faEyeSlash,
  faFileExport,
  faLock,
  faMagnifyingGlass,
  faPenToSquare,
  faPlus,
  faRotateLeft,
  faShieldHalved,
  faTrash,
  faTrashArrowUp,
  faTriangleExclamation,
  faUserCheck,
  faUserShield,
  faUserSlash,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

import styles from "./admin.module.css";
import {
  adminFrequenciesService,
  adminTrashService,
  adminUsersService,
  ApiRequestError,
  emitToast,
  extractEnumOptions,
  formatShortDate,
  makeInitials,
  syncVoiceTranscriptToSavedRecord,
  TrashResourceType,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";
import {
  createDefaultPagePermissions,
  DEFAULT_ROLE_OPTIONS,
  formatRoleLabel,
  PERMISSION_PAGES,
  WORKSPACE_MODULES,
} from "@/lib/permissions";
import type { ModulePermissionLevel, PermissionPageKey } from "@/types/api";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

const TRASH_TYPES: Array<{ value: TrashResourceType; label: string }> = [
  { value: "doctors", label: "Doctors" },
  { value: "centers", label: "Centers" },
  { value: "products", label: "Products" },
  { value: "demos", label: "Demos" },
  { value: "sales", label: "Sales" },
  { value: "conferences", label: "Conferences & Events" },
  { value: "users", label: "Users" },
  { value: "visits", label: "Visits" },
  { value: "trips", label: "Transportation / Trips" },
  { value: "tasks", label: "Weekly Plan Tasks" },
  { value: "opportunities", label: "Sales Funnel" },
];

const AVATAR_PALETTE = [
  "#059669",
  "#475569",
  "#be123c",
  "#7c3aed",
  "#d97706",
  "#0284c7",
];

function createDefaultModulePermissions(): Record<string, ModulePermissionLevel> {
  const map: Record<string, ModulePermissionLevel> = {};
  for (const mod of WORKSPACE_MODULES) {
    map[mod.key] = "view_and_edit";
  }
  return map;
}

function isUserActive(u: Record<string, unknown>): boolean {
  return u.status !== undefined
    ? String(u.status).toLowerCase() === "active"
    : u.is_active !== false;
}

function isUserEmailVerified(u: Record<string, unknown>): boolean {
  if (typeof u.email_verified === "boolean") {
    return u.email_verified;
  }
  return Boolean(u.email_verified_at);
}

function getUserRegionName(u: Record<string, unknown>): string {
  const regionObj = (u.region ?? null) as Record<string, unknown> | null;
  return String(u.region_name ?? regionObj?.name ?? regionObj?.name_en ?? "—");
}

function formatTrashLabel(type: TrashResourceType): string {
  return TRASH_TYPES.find((t) => t.value === type)?.label ?? type;
}

export default function AdminPage() {
  const { user, lookups, backendOffline, refreshLookups } = useAuth();
  const { consumePendingForSave } = useVoice();
  const { exporting, startExport } = useAsyncExport();

  const [activeTab, setActiveTab] = useState<"users" | "frequencies" | "trash">("users");
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [frequencies, setFrequencies] = useState<Array<Record<string, unknown>>>([]);
  const [apiRegions, setApiRegions] = useState<Array<Record<string, unknown>>>([]);
  const [trashType, setTrashType] = useState<TrashResourceType>("doctors");
  const [trashItems, setTrashItems] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);

  // Filter / Search State
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled">("all");
  const [trashSearch, setTrashSearch] = useState("");

  // Add / Edit User Modal State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [formRole, setFormRole] = useState<string>("engineering");
  const [formStatus, setFormStatus] = useState<"active" | "disabled">("active");
  const [formPassword, setFormPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formNotes, setFormNotes] = useState("");
  const [savingUser, setSavingUser] = useState(false);

  // Permissions Modal State
  const [permUser, setPermUser] = useState<Record<string, unknown> | null>(null);
  const [permModules, setPermModules] = useState<Record<string, ModulePermissionLevel>>(
    () => createDefaultModulePermissions()
  );
  const [permPages, setPermPages] = useState<Record<PermissionPageKey, boolean>>(
    () => createDefaultPagePermissions()
  );
  const [permCanMarkPaid, setPermCanMarkPaid] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  // Installment Frequencies Modal State
  const [isFreqModalOpen, setIsFreqModalOpen] = useState(false);
  const [editingFreqId, setEditingFreqId] = useState<string | null>(null);
  const [freqNameEn, setFreqNameEn] = useState("");
  const [freqNameAr, setFreqNameAr] = useState("");
  const [freqMonths, setFreqMonths] = useState("1");
  const [freqIsActive, setFreqIsActive] = useState(true);
  const [savingFreq, setSavingFreq] = useState(false);

  const roleOptions = useMemo(() => {
    const opts = extractEnumOptions(lookups?.enums?.roles);
    if (opts.length > 0) return opts;
    return DEFAULT_ROLE_OPTIONS;
  }, [lookups?.enums?.roles]);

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

  const userStats = useMemo(() => {
    let activeCount = 0;
    let disabledCount = 0;
    for (const u of users) {
      if (isUserActive(u)) activeCount += 1;
      else disabledCount += 1;
    }
    return {
      total: users.length,
      active: activeCount,
      disabled: disabledCount,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const active = isUserActive(u);
      const role = String(u.role ?? "engineer").toLowerCase();
      const regionName = getUserRegionName(u).toLowerCase();
      const name = String(u.name ?? "").toLowerCase();
      const email = String(u.email ?? "").toLowerCase();
      const phone = String(u.phone ?? "").toLowerCase();
      const jobTitle = String(u.job_title ?? "").toLowerCase();

      const matchesSearch =
        !q ||
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        jobTitle.includes(q) ||
        regionName.includes(q);
      const matchesRole = roleFilter === "all" || role === roleFilter;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && active) ||
        (statusFilter === "disabled" && !active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, userSearch, roleFilter, statusFilter]);

  const filteredTrashItems = useMemo(() => {
    const q = trashSearch.trim().toLowerCase();
    if (!q) return trashItems;
    return trashItems.filter((item) => {
      const id = String(item.id ?? "").toLowerCase();
      const label = String(item.name ?? item.label ?? item.title ?? item.email ?? "").toLowerCase();
      return id.includes(q) || label.includes(q);
    });
  }, [trashItems, trashSearch]);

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
    } else if (activeTab === "frequencies") {
      adminFrequenciesService
        .list()
        .then((res) => {
          if (active) setFrequencies(Array.isArray(res.data) ? res.data : []);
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
      <div className={styles.container}>
        <div className={styles.accessDeniedCard}>
          <div className={styles.accessDeniedIcon}>
            <FontAwesomeIcon icon={faLock} />
          </div>
          <h2 className={styles.accessDeniedTitle}>Admin Access Required</h2>
          <p className={styles.accessDeniedText}>
            You do not have permission to view this page. Contact an administrator if you need
            elevated workspace privileges.
          </p>
        </div>
      </div>
    );
  }

  const handleOpenAddUser = () => {
    setEditingUserId(null);
    setFormName("");
    setFormEmail("");
    setFormPhone("");
    setPhoneError(null);
    setFormRole("engineering");
    setFormStatus("active");
    setFormPassword("");
    setShowPassword(false);
    setFormNotes("");
    setIsUserModalOpen(true);
  };

  const handleOpenEditUser = (u: Record<string, unknown>) => {
    const id = String(u.id ?? "");
    const active = isUserActive(u);
    const rawRole = String(u.role ?? "engineering").toLowerCase();
    setEditingUserId(id);
    setFormName(String(u.name ?? ""));
    setFormEmail(String(u.email ?? ""));
    setFormPhone(String(u.phone ?? ""));
    setPhoneError(null);
    setFormRole(rawRole === "engineer" ? "engineering" : rawRole);
    setFormStatus(active ? "active" : "disabled");
    setFormPassword("");
    setShowPassword(false);
    setFormNotes(String(u.notes ?? ""));
    setIsUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim() || savingUser) return;
    setSavingUser(true);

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
      if (err instanceof ApiRequestError && err.status === 422 && err.errors?.phone?.[0]) {
        setPhoneError(err.errors.phone[0]);
      }
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to save account.");
    } finally {
      setSavingUser(false);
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
    const defaultPages = createDefaultPagePermissions();
    const rawPerms = (u.permissions ?? {}) as Record<string, unknown>;
    const rawMods = (rawPerms.modules ?? {}) as Record<string, ModulePermissionLevel>;
    const rawPages = (rawPerms.pages ?? {}) as Partial<Record<PermissionPageKey, boolean>>;
    setPermModules({ ...defaults, ...rawMods });
    setPermPages({ ...defaultPages, ...rawPages });
    setPermCanMarkPaid(rawPerms.can_mark_installments_paid === true);
    try {
      const res = await adminUsersService.get(String(u.id));
      const pObj = (res.data?.permissions ?? {}) as Record<string, unknown>;
      const mods = (pObj.modules ?? {}) as Record<string, ModulePermissionLevel>;
      const pgs = (pObj.pages ?? {}) as Partial<Record<PermissionPageKey, boolean>>;
      setPermModules({ ...defaults, ...mods });
      setPermPages({ ...defaultPages, ...pgs });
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
        pages: permPages,
        can_mark_installments_paid: permCanMarkPaid,
      });
      setUsers((prev) =>
        prev.map((u) =>
          String(u.id) === targetId
            ? {
                ...u,
                permissions: {
                  modules: permModules,
                  pages: permPages,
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
    const key = String(id);
    if (resendingUserId === key) return;
    setResendingUserId(key);
    try {
      const res = await adminUsersService.resendVerification(id);
      emitToast("success", res?.message || "Verification email resent.");
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to resend.");
    } finally {
      setResendingUserId(null);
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

  const loadFrequencies = async () => {
    const res = await adminFrequenciesService.list();
    setFrequencies(Array.isArray(res.data) ? res.data : []);
  };

  const handleOpenAddFrequency = () => {
    setEditingFreqId(null);
    setFreqNameEn("");
    setFreqNameAr("");
    setFreqMonths("1");
    setFreqIsActive(true);
    setIsFreqModalOpen(true);
  };

  const handleOpenEditFrequency = (f: Record<string, unknown>) => {
    setEditingFreqId(String(f.id ?? ""));
    setFreqNameEn(String(f.name_en ?? f.label ?? f.name ?? ""));
    setFreqNameAr(String(f.name_ar ?? ""));
    setFreqMonths(String(f.months_interval ?? 1));
    setFreqIsActive(f.is_active !== false);
    setIsFreqModalOpen(true);
  };

  const handleSaveFrequency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!freqNameEn.trim() || savingFreq) return;
    const months = Number(freqMonths);
    if (!Number.isInteger(months) || months < 1) {
      emitToast("warning", "Months interval must be a whole number >= 1.");
      return;
    }
    setSavingFreq(true);
    const payload: Record<string, unknown> = {
      name_en: freqNameEn.trim(),
      name_ar: freqNameAr.trim() || null,
      months_interval: months,
      is_active: freqIsActive,
    };
    try {
      if (editingFreqId) {
        await adminFrequenciesService.update(editingFreqId, payload);
        emitToast("success", "Frequency updated.");
      } else {
        await adminFrequenciesService.create(payload);
        emitToast("success", "Frequency created.");
      }
      setIsFreqModalOpen(false);
      await loadFrequencies();
      void refreshLookups();
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to save frequency.");
    } finally {
      setSavingFreq(false);
    }
  };

  const handleToggleFrequencyActive = async (f: Record<string, unknown>) => {
    const id = String(f.id ?? "");
    if (!id) return;
    const nextActive = f.is_active === false;
    try {
      await adminFrequenciesService.update(id, { is_active: nextActive });
      emitToast("success", `Frequency ${nextActive ? "activated" : "deactivated"}.`);
      await loadFrequencies();
      void refreshLookups();
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to update frequency.");
    }
  };

  const handleDeleteFrequency = async (f: Record<string, unknown>) => {
    const id = String(f.id ?? "");
    const label = String(f.name_en ?? f.label ?? f.value ?? id);
    if (!id || !confirm(`Delete frequency "${label}"?`)) return;
    try {
      await adminFrequenciesService.remove(id);
      emitToast("success", "Frequency removed.");
      await loadFrequencies();
      void refreshLookups();
    } catch (err) {
      emitToast("error", err instanceof ApiRequestError ? err.message : "Failed to remove frequency.");
    }
  };

  const handleExportUsers = () => {
    if (exporting) return;
    void startExport(
      () => adminUsersService.export(),
      () =>
        downloadCsvFile(
          `ViewTec_Users_Export_${new Date().toISOString().slice(0, 10)}.csv`,
          ["ID", "Name", "Email", "Role", "Phone", "Region", "Status", "Email Verified"],
          filteredUsers.map((u) => [
            String(u.id ?? ""),
            String(u.name ?? ""),
            String(u.email ?? ""),
            String(u.role ?? ""),
            String(u.phone ?? ""),
            getUserRegionName(u),
            isUserActive(u) ? "Active" : "Disabled",
            isUserEmailVerified(u) ? "Verified" : "Unverified",
          ])
        )
    );
  };

  return (
    <div className={styles.container}>
      {/* ================= PAGE HEADER ================= */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Admin Panel</h1>
      </div>

        {activeTab === "users" && (
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.exportBtn}
              disabled={exporting}
              onClick={handleExportUsers}
            >
              <FontAwesomeIcon icon={faFileExport} />
              <span>{exporting ? "Exporting..." : "Export Users"}</span>
            </button>
            <button type="button" className={styles.addBtn} onClick={handleOpenAddUser}>
              <FontAwesomeIcon icon={faPlus} />
              <span>Add User</span>
            </button>
          </div>
        )}
      </div>

      {/* ================= OFFLINE BANNER ================= */}
      {backendOffline && (
        <div className={styles.offlineBanner}>
          <FontAwesomeIcon icon={faTriangleExclamation} />
          <span>Backend is offline. Connect the API server to load live admin data.</span>
        </div>
      )}

      {/* ================= TABS & SUMMARY BAR ================= */}
      <div className={styles.tabsBar}>
        <div className={styles.tabsGroup}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "users" ? styles.tabActive : ""}`}
            onClick={() => setActiveTab("users")}
          >
            <FontAwesomeIcon icon={faUsers} />
            <span>Users</span>
            <span
              className={`${styles.tabCountBadge} ${
                activeTab !== "users" ? styles.tabCountBadgeInactive : ""
              }`}
            >
              {users.length}
            </span>
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "frequencies" ? styles.tabActive : ""}`}
            onClick={() => setActiveTab("frequencies")}
          >
            <FontAwesomeIcon icon={faCalendarDays} />
            <span>Frequencies</span>
            {activeTab === "frequencies" && (
              <span className={styles.tabCountBadge}>{frequencies.length}</span>
            )}
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "trash" ? styles.tabActive : ""}`}
            onClick={() => setActiveTab("trash")}
          >
            <FontAwesomeIcon icon={faTrashArrowUp} />
            <span>Trash &amp; Restore</span>
            {activeTab === "trash" && (
              <span className={styles.tabCountBadge}>{trashItems.length}</span>
            )}
          </button>
        </div>

        {activeTab === "users" && (
          <div className={styles.summaryPills}>
            <span className={styles.summaryPill}>
              <span className={styles.summaryDotGreen} />
              {userStats.active} Active
            </span>
            <span className={styles.summaryPill}>
              <span className={styles.summaryDotRed} />
              {userStats.disabled} Disabled
            </span>
          </div>
        )}
      </div>

      {activeTab === "users" ? (
        <>
          {/* ================= USERS FILTER BAR ================= */}
          <div className={styles.filterBar}>
            <div className={styles.filterControls}>
              <div className={styles.searchBox}>
                <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
                <input
                  type="text"
                  placeholder="Search name, email, region..."
                  className={styles.searchInput}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.filterRight}>
              <div className={styles.filterSelectWrapper}>
                <select
                  className={styles.filterSelect}
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="all">All roles</option>
                  {roleOptions.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
              </div>

              <div className={styles.filterSelectWrapper}>
                <select
                  className={styles.filterSelect}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | "active" | "disabled")
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
                <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
              </div>
            </div>
          </div>

          {/* ================= USERS TABLE CARD ================= */}
          <div className={styles.tableCard}>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead className={styles.thead}>
                  <tr>
                    <th className={styles.th}>User</th>
                    <th className={styles.th}>Email</th>
                    <th className={styles.th}>Region</th>
                    <th className={styles.th}>Role</th>
                    <th className={styles.th}>Status</th>
                    <th className={styles.th}>Verification</th>
                    <th className={`${styles.th} ${styles.thActions}`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className={styles.emptyCell}>
                        Loading users...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.emptyCell}>
                        <div className={styles.emptyInner}>
                          <FontAwesomeIcon icon={faUsers} className={styles.emptyIcon} />
                          <span>No matching users found.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u, idx) => {
                      const id = String(u.id);
                      const name = String(u.name ?? "User");
                      const email = String(u.email ?? "");
                      const jobTitle = String(u.job_title ?? "").trim();
                      const phone = String(u.phone ?? "").trim();
                      const subMeta = jobTitle || phone || "";
                      const active = isUserActive(u);
                      const verified = isUserEmailVerified(u);
                      const role = String(u.role ?? "engineer").toLowerCase();
                      const regionName = getUserRegionName(u);
                      const avatarBg = AVATAR_PALETTE[idx % AVATAR_PALETTE.length];

                      return (
                        <tr key={id} className={styles.tr}>
                          <td className={styles.td}>
                            <div className={styles.userCell}>
                              <div
                                className={styles.avatarCircle}
                                style={{ backgroundColor: avatarBg }}
                              >
                                {makeInitials(name)}
                              </div>
                              <div className={styles.userMeta}>
                                <span className={styles.userName}>{name}</span>
                                {subMeta && <span className={styles.userSub}>{subMeta}</span>}
                              </div>
                            </div>
                          </td>
                          <td className={styles.td}>
                            <span className={styles.emailText}>{email}</span>
                          </td>
                          <td className={styles.td}>
                            <span className={styles.regionText}>{regionName}</span>
                          </td>
                          <td className={styles.td}>
                            <span
                              className={`${styles.roleBadge} ${
                                role === "admin" ? styles.roleAdmin : styles.roleEngineer
                              }`}
                            >
                              {role === "admin" && <FontAwesomeIcon icon={faUserShield} />}
                              {formatRoleLabel(u.role, u.role_label)}
                            </span>
                          </td>
                          <td className={styles.td}>
                            <span
                              className={`${styles.statusBadge} ${
                                active ? styles.statusActive : styles.statusDisabled
                              }`}
                            >
                              <span className={styles.statusDot} />
                              {active ? "Active" : "Disabled"}
                            </span>
                          </td>
                          <td className={styles.td}>
                            <span
                              className={`${styles.verifyBadge} ${
                                verified ? styles.verifyVerified : styles.verifyUnverified
                              }`}
                            >
                              <FontAwesomeIcon icon={verified ? faCircleCheck : faClock} />
                              {verified ? "Verified" : "Unverified"}
                            </span>
                          </td>
                          <td className={styles.td}>
                            <div className={styles.actionsCell}>
                              {!verified && (
                                <button
                                  type="button"
                                  className={styles.resendBtn}
                                  disabled={resendingUserId === id}
                                  title="Resend Verification Email"
                                  aria-label={`Resend verification email for ${name}`}
                                  onClick={() => void handleResendVerification(id)}
                                >
                                  <FontAwesomeIcon icon={faEnvelope} />
                                  <span>
                                    {resendingUserId === id
                                      ? "Sending..."
                                      : "Resend Verification"}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnPerms}`}
                                title="Permissions"
                                aria-label={`Permissions for ${name}`}
                                onClick={() => void handleOpenPermissions(u)}
                              >
                                <FontAwesomeIcon icon={faShieldHalved} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnEdit}`}
                                title="Edit Account"
                                aria-label={`Edit account for ${name}`}
                                onClick={() => handleOpenEditUser(u)}
                              >
                                <FontAwesomeIcon icon={faPenToSquare} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${
                                  active ? styles.actionBtnDisable : styles.actionBtnActivate
                                }`}
                                title={active ? "Disable Account" : "Activate Account"}
                                aria-label={`${active ? "Disable" : "Activate"} account for ${name}`}
                                onClick={() => void handleToggleActive(id, active)}
                              >
                                <FontAwesomeIcon icon={active ? faUserSlash : faUserCheck} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnDelete}`}
                                title="Remove Account"
                                aria-label={`Remove account for ${name}`}
                                onClick={() => void handleDeleteUser(u)}
                              >
                                <FontAwesomeIcon icon={faTrash} />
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
            <div className={styles.tableFooter}>
              <span>
                Showing {filteredUsers.length} of {users.length} accounts
              </span>
              <span>
                {userStats.active} active &middot; {userStats.disabled} disabled
              </span>
            </div>
          </div>
        </>
      ) : activeTab === "frequencies" ? (
        <>
          <div className={styles.filterBar} style={{ justifyContent: "space-between" }}>
            <span className={styles.filterLabel}>
              Installment frequencies available on Sales Payment Plans
            </span>
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleOpenAddFrequency}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Add Frequency</span>
            </button>
          </div>

          <div className={styles.tableCard}>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead className={styles.thead}>
                  <tr>
                    <th className={styles.th}>English Name</th>
                    <th className={styles.th}>Arabic Name</th>
                    <th className={styles.th}>Interval (Months)</th>
                    <th className={styles.th}>Status</th>
                    <th className={`${styles.th} ${styles.thActions}`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className={styles.emptyCell}>
                        Loading frequencies...
                      </td>
                    </tr>
                  ) : frequencies.length === 0 ? (
                    <tr>
                      <td colSpan={5} className={styles.emptyCell}>
                        <div className={styles.emptyInner}>
                          <FontAwesomeIcon icon={faCalendarDays} className={styles.emptyIcon} />
                          <span>No installment frequencies configured.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    frequencies.map((f) => {
                      const id = String(f.id ?? "");
                      const active = f.is_active !== false;
                      return (
                        <tr key={id} className={styles.tr}>
                          <td className={styles.td}>
                            <span style={{ fontWeight: 600 }}>
                              {String(f.name_en ?? f.label ?? f.value ?? "—")}
                            </span>
                          </td>
                          <td className={styles.td}>{String(f.name_ar ?? "—")}</td>
                          <td className={styles.td}>
                            {Number(f.months_interval ?? 1)} month(s)
                          </td>
                          <td className={styles.td}>
                            <span
                              className={`${styles.statusBadge} ${
                                active ? styles.statusActive : styles.statusDisabled
                              }`}
                            >
                              <span className={styles.statusDot} />
                              {active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className={styles.td}>
                            <div className={styles.actionsCell}>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnEdit}`}
                                title="Edit Frequency"
                                aria-label="Edit Frequency"
                                onClick={() => handleOpenEditFrequency(f)}
                              >
                                <FontAwesomeIcon icon={faPenToSquare} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${
                                  active ? styles.actionBtnDisable : styles.actionBtnActivate
                                }`}
                                title={active ? "Deactivate" : "Activate"}
                                aria-label={active ? "Deactivate" : "Activate"}
                                onClick={() => void handleToggleFrequencyActive(f)}
                              >
                                <FontAwesomeIcon icon={active ? faUserSlash : faUserCheck} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.actionBtn} ${styles.actionBtnDelete}`}
                                title="Delete Frequency"
                                aria-label="Delete Frequency"
                                onClick={() => void handleDeleteFrequency(f)}
                              >
                                <FontAwesomeIcon icon={faTrash} />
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
            <div className={styles.tableFooter}>
              <span>
                Showing {frequencies.length} installment{" "}
                {frequencies.length === 1 ? "frequency" : "frequencies"}
              </span>
              <span>Synced with Sales payment plans</span>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* ================= TRASH FILTER BAR ================= */}
          <div className={styles.filterBar}>
            <div className={styles.filterControls}>
              <div className={styles.searchBox}>
                <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
                <input
                  type="text"
                  placeholder={`Search deleted ${formatTrashLabel(trashType).toLowerCase()}...`}
                  className={styles.searchInput}
                  value={trashSearch}
                  onChange={(e) => setTrashSearch(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.filterRight}>
              <span className={styles.filterLabel}>Resource Type:</span>
              <div className={styles.filterSelectWrapper}>
                <select
                  className={styles.filterSelect}
                  value={trashType}
                  onChange={(e) => {
                    setTrashSearch("");
                    setTrashType(e.target.value as TrashResourceType);
                  }}
                >
                  {TRASH_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
              </div>
            </div>
          </div>

          {/* ================= TRASH TABLE CARD ================= */}
          <div className={styles.tableCard}>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead className={styles.thead}>
                  <tr>
                    <th className={styles.th}>ID</th>
                    <th className={styles.th}>Record</th>
                    <th className={styles.th}>Deleted At</th>
                    <th className={`${styles.th} ${styles.thActions}`}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className={styles.emptyCell}>
                        Loading deleted records...
                      </td>
                    </tr>
                  ) : filteredTrashItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className={styles.emptyCell}>
                        <div className={styles.emptyInner}>
                          <FontAwesomeIcon icon={faTrashArrowUp} className={styles.emptyIcon} />
                          <span>
                            No deleted {formatTrashLabel(trashType).toLowerCase()} found.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTrashItems.map((item) => {
                      const id = String(item.id);
                      const label = String(
                        item.name ?? item.label ?? item.title ?? item.email ?? `${trashType} #${id}`
                      );
                      const rawDeleted = item.deleted_at;
                      const formattedDeleted =
                        typeof rawDeleted === "string" && rawDeleted
                          ? formatShortDate(rawDeleted) || rawDeleted
                          : "—";

                      return (
                        <tr key={id} className={styles.tr}>
                          <td className={styles.td}>
                            <span className={styles.idPill}>#{id}</span>
                          </td>
                          <td className={styles.td}>
                            <span className={styles.trashLabel}>{label}</span>
                          </td>
                          <td className={styles.td}>
                            <span className={styles.dateText}>{formattedDeleted}</span>
                          </td>
                          <td className={styles.td}>
                            <div className={styles.actionsCell}>
                              <button
                                type="button"
                                className={styles.restoreBtn}
                                onClick={() => void handleRestore(id)}
                              >
                                <FontAwesomeIcon icon={faRotateLeft} />
                                <span>Restore</span>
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
            <div className={styles.tableFooter}>
              <span>
                Showing {filteredTrashItems.length} deleted{" "}
                {formatTrashLabel(trashType).toLowerCase()}
              </span>
              <span>Items can be restored back to active workspace data</span>
            </div>
          </div>
        </>
      )}

      {/* ================= ADD / EDIT ACCOUNT MODAL ================= */}
      {isUserModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsUserModalOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingUserId ? "Edit Account" : "Add User"}
                </h2>
                <p className={styles.modalSubtitle}>
                  {editingUserId
                    ? "Update account profile, role, and access status."
                    : "Create a new team member account with assigned role."}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsUserModalOpen(false)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form className={styles.modalForm} onSubmit={handleSaveUser}>
              <div className={styles.formGrid}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Full Name <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={styles.input}
                    placeholder="e.g. Omar Hassan"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Email <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    className={styles.input}
                    placeholder="name@viewtec.com"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Phone</label>
                  <input
                    type="text"
                    className={styles.input}
                    style={phoneError ? { borderColor: "#dc2626" } : undefined}
                    placeholder="+20 100 000 0000"
                    value={formPhone}
                    onChange={(e) => {
                      setFormPhone(e.target.value);
                      setPhoneError(null);
                    }}
                  />
                  {phoneError && (
                    <span style={{ color: "#dc2626", fontSize: "12px", marginTop: "4px", display: "block" }}>
                      {phoneError}
                    </span>
                  )}
                </div>

                <div className={styles.formGrid}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Role</label>
                    <div className={styles.filterSelectWrapper}>
                      <select
                        className={styles.select}
                        value={formRole}
                        onChange={(e) => setFormRole(e.target.value)}
                      >
                        {roleOptions.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                      <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                    </div>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Account Status</label>
                    <div className={styles.filterSelectWrapper}>
                      <select
                        className={styles.select}
                        value={formStatus}
                        onChange={(e) =>
                          setFormStatus(e.target.value === "disabled" ? "disabled" : "active")
                        }
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                      </select>
                      <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                    </div>
                  </div>
                </div>

                {!editingUserId && (
                  <div className={styles.formFieldFull}>
                    <label className={styles.formLabel}>Temporary Password</label>
                    <div className={styles.passwordWrapper}>
                      <input
                        type={showPassword ? "text" : "password"}
                        className={styles.passwordInput}
                        placeholder="Leave blank for Password123!"
                        value={formPassword}
                        onChange={(e) => setFormPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className={styles.passwordToggle}
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        <FontAwesomeIcon icon={showPassword ?   faEye : faEyeSlash} />
                      </button>
                    </div>
                  </div>
                )}

                <div className={styles.formFieldFull}>
                  <label className={styles.formLabel}>Notes</label>
                  <div className={styles.notesWrapper}>
                    <textarea
                      rows={3}
                      className={styles.textarea}
                      placeholder="Optional account notes or territory coverage details..."
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                    />
                    <VoiceRecorderButton
                      context="users.notes"
                      className={styles.micBtn}
                      onTranscript={(t) =>
                        setFormNotes((prev) => (prev ? `${prev}\n${t}` : t))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsUserModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn} disabled={savingUser}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>
                    {savingUser
                      ? "Saving..."
                      : editingUserId
                        ? "Update Account"
                        : "Create Account"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= PERMISSIONS MODAL ================= */}
      {permUser && (
        <div className={styles.modalOverlay} onClick={() => setPermUser(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  Permissions — {String(permUser.name ?? "")}
                </h2>
                <p className={styles.modalSubtitle}>{String(permUser.email ?? "")}</p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setPermUser(null)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className={styles.permList}>
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: "#64748b",
                  marginBottom: 4,
                }}
              >
                Visible Pages
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                  gap: 8,
                  marginBottom: 14,
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: "#f8fafc",
                  border: "1px solid #e2e8f0",
                }}
              >
                {PERMISSION_PAGES.map((pg) => (
                  <label
                    key={pg.key}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 13,
                      fontWeight: 500,
                      color: "#1e293b",
                      cursor: "pointer",
                      margin: 0,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={permPages[pg.key] !== false}
                      onChange={(e) =>
                        setPermPages((prev) => ({ ...prev, [pg.key]: e.target.checked }))
                      }
                    />
                    <span>{pg.label}</span>
                  </label>
                ))}
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: "#64748b",
                  marginBottom: 4,
                }}
              >
                Module Access
              </div>
              {WORKSPACE_MODULES.map((mod) => {
                const val = permModules[mod.key] ?? "view_and_edit";
                return (
                  <div key={mod.key} className={styles.permRow}>
                    <span className={styles.permModuleName}>{mod.label}</span>
                    <div className={styles.permSegmentGroup} role="group">
                      <button
                        type="button"
                        className={`${styles.permSegmentBtn} ${
                          val === "view_only" ? styles.permSegmentViewOnly : ""
                        }`}
                        onClick={() =>
                          setPermModules((prev) => ({ ...prev, [mod.key]: "view_only" }))
                        }
                      >
                        View Only
                      </button>
                      <button
                        type="button"
                        className={`${styles.permSegmentBtn} ${
                          val === "view_and_edit" ? styles.permSegmentEdit : ""
                        }`}
                        onClick={() =>
                          setPermModules((prev) => ({
                            ...prev,
                            [mod.key]: "view_and_edit",
                          }))
                        }
                      >
                        View &amp; Edit
                      </button>
                    </div>
                  </div>
                );
              })}

              <label className={styles.permSwitchCard} htmlFor="perm-can-mark-paid">
                <div className={styles.permSwitchLabel}>
                  <span className={styles.permSwitchTitle}>
                    Allow marking sales installments as paid
                  </span>
                  <span className={styles.permSwitchHint}>
                    Grants permission to confirm installment payments on sales contracts
                  </span>
                </div>
                <span className={styles.toggleSwitch}>
                  <input
                    id="perm-can-mark-paid"
                    type="checkbox"
                    className={styles.toggleInput}
                    checked={permCanMarkPaid}
                    onChange={(e) => setPermCanMarkPaid(e.target.checked)}
                  />
                  <span className={styles.toggleTrack}>
                    <span className={styles.toggleThumb} />
                  </span>
                </span>
              </label>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setPermUser(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.saveBtn}
                disabled={savingPerms}
                onClick={() => void handleSavePermissions()}
              >
                <FontAwesomeIcon icon={faCheck} />
                <span>{savingPerms ? "Saving..." : "Save permissions"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ================= ADD / EDIT FREQUENCY MODAL ================= */}
      {isFreqModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => !savingFreq && setIsFreqModalOpen(false)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 480 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingFreqId ? "Edit Installment Frequency" : "Add Installment Frequency"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Configure frequency labels and month spacing for Sales payment plans.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                disabled={savingFreq}
                onClick={() => setIsFreqModalOpen(false)}
                aria-label="Close modal"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form className={styles.modalForm} onSubmit={(e) => void handleSaveFrequency(e)}>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    English Name <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={styles.input}
                    placeholder="e.g. Semi-Annual"
                    value={freqNameEn}
                    onChange={(e) => setFreqNameEn(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Arabic Name</label>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder="e.g. نصف سنوي"
                    value={freqNameAr}
                    onChange={(e) => setFreqNameAr(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Months Interval <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    className={styles.input}
                    value={freqMonths}
                    onChange={(e) => setFreqMonths(e.target.value)}
                  />
                </div>

                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={freqIsActive}
                    onChange={(e) => setFreqIsActive(e.target.checked)}
                  />
                  <span>Active (available in Sales dropdown)</span>
                </label>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  disabled={savingFreq}
                  onClick={() => setIsFreqModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.saveBtn}
                  disabled={savingFreq}
                >
                  <FontAwesomeIcon icon={faCheck} />
                  <span>{savingFreq ? "Saving..." : "Save Frequency"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
