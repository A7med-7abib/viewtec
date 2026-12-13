"use client";

import React, { useState, useMemo, useEffect } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import Link from "next/link";
config.autoAddCss = false;

import styles from "./team.module.css";
import {
  adminUsersService,
  ApiRequestError,
  emitToast,
  mapEngineerFromApi,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";
import { WORKSPACE_MODULES } from "@/lib/permissions";
import type { ModulePermissionLevel } from "@/types/api";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faFileExport,
  faMagnifyingGlass,
  faChevronDown,
  faPen,
  faXmark,
  faTrashCan,
  faCheck,
  faShieldHalved,
} from "@fortawesome/free-solid-svg-icons";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

function createDefaultModulePermissions(): Record<string, ModulePermissionLevel> {
  const map: Record<string, ModulePermissionLevel> = {};
  for (const mod of WORKSPACE_MODULES) {
    map[mod.key] = "view_and_edit";
  }
  return map;
}

export interface Engineer {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  region: string;
  email: string;
  phone: string;
  jobTitle: string;
  status: "Active" | "Inactive" | "Pending";
  performance: "Top performance" | "Average" | "Under review";
  notes?: string;
  password?: string;
  permissions?: {
    modules: Record<string, ModulePermissionLevel>;
    can_mark_installments_paid: boolean;
  };
}

const AVATAR_COLORS = ["#059669", "#475569", "#be123c", "#7c3aed", "#d97706", "#0284c7"];

export default function TeamPage() {
  const { lookups } = useAuth();
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();

  const [apiRegions, setApiRegions] = useState<Array<Record<string, unknown>>>([]);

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

  const [engineers, setEngineers] = useState<Engineer[]>([]);

  const JOB_TITLES = useMemo(() => {
    const titles = Array.from(
      new Set(engineers.map((e) => e.jobTitle).filter(Boolean))
    );
    return titles;
  }, [engineers]);
  const { exporting, startExport } = useAsyncExport();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [perfFilter, setPerfFilter] = useState("all");

  useEffect(() => {
    let active = true;
    adminUsersService
      .list({ per_page: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setEngineers(
          rows.map((u, idx) => mapEngineerFromApi(u as Record<string, unknown>, idx))
        );
        const resRegions = (res as unknown as Record<string, unknown>).regions;
        if (Array.isArray(resRegions)) {
          setApiRegions(resRegions as Array<Record<string, unknown>>);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load team."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return resumePendingForTargetType(
      "user",
      (targetId) => {
        setEngineers((prev) =>
          prev.map((eng) =>
            eng.id === targetId && !eng.notes
              ? { ...eng, notes: "Transcribing voice note..." }
              : eng
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await adminUsersService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setEngineers((prev) =>
            prev.map((eng) => (eng.id === targetId ? { ...eng, notes: freshText } : eng))
          );
        } catch {
          setEngineers((prev) =>
            prev.map((eng) => (eng.id === targetId ? { ...eng, notes: transcript } : eng))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Modal State for Add & Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form Fields
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formJobTitle, setFormJobTitle] = useState("");
  const [formRegionId, setFormRegionId] = useState("");
  const [formStatus, setFormStatus] = useState<Engineer["status"]>("Active");
  const [formPassword, setFormPassword] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // View Details Modal
  const [viewingEngineer, setViewingEngineer] = useState<Engineer | null>(null);

  // Permissions Modal
  const [permEngineer, setPermEngineer] = useState<Engineer | null>(null);
  const [permModules, setPermModules] = useState<Record<string, ModulePermissionLevel>>(() =>
    createDefaultModulePermissions()
  );
  const [permCanMarkPaid, setPermCanMarkPaid] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const handleOpenPermissions = async (eng: Engineer) => {
    setPermEngineer(eng);
    const defaults = createDefaultModulePermissions();
    const existing = eng.permissions?.modules ?? {};
    setPermModules({ ...defaults, ...existing });
    setPermCanMarkPaid(Boolean(eng.permissions?.can_mark_installments_paid));
    try {
      const res = await adminUsersService.get(eng.id);
      const mapped = mapEngineerFromApi((res.data ?? {}) as Record<string, unknown>);
      setPermModules({ ...defaults, ...(mapped.permissions?.modules ?? {}) });
      setPermCanMarkPaid(Boolean(mapped.permissions?.can_mark_installments_paid));
    } catch {
      // Keep local values if fetch fails
    }
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permEngineer) return;
    setSavingPerms(true);
    try {
      await adminUsersService.updatePermissions(permEngineer.id, {
        modules: permModules,
        can_mark_installments_paid: permCanMarkPaid,
      });
      setEngineers((prev) =>
        prev.map((eng) =>
          eng.id === permEngineer.id
            ? {
                ...eng,
                permissions: {
                  modules: { ...permModules },
                  can_mark_installments_paid: permCanMarkPaid,
                },
              }
            : eng
        )
      );
      setPermEngineer(null);
      emitToast("success", "Engineer permissions updated.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update permissions."
      );
    } finally {
      setSavingPerms(false);
    }
  };

  // Filtered Engineers
  const filteredEngineers = useMemo(() => {
    return engineers.filter((eng) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        eng.name.toLowerCase().includes(q) ||
        eng.email.toLowerCase().includes(q) ||
        eng.phone.includes(q) ||
        eng.region.toLowerCase().includes(q);

      const matchStatus = statusFilter === "all" || eng.status === statusFilter;
      const matchPerf = perfFilter === "all" || eng.performance === perfFilter;

      return matchSearch && matchStatus && matchPerf;
    });
  }, [engineers, searchTerm, statusFilter, perfFilter]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingId(null);
    setFormName("");
    setFormEmail("");
    setFormPhone("");
    setFormJobTitle(JOB_TITLES[0] ?? "");
    setFormRegionId(regionOptions[0]?.id ?? "");
    setFormStatus("Active");
    setFormPassword("");
    setFormNotes("");
    setShowPassword(false);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (eng: Engineer) => {
    setEditingId(eng.id);
    setFormName(eng.name);
    setFormEmail(eng.email);
    setFormPhone(eng.phone);
    setFormJobTitle(eng.jobTitle);
    const matchedReg = regionOptions.find(
      (r) => r.name.toLowerCase() === eng.region.toLowerCase()
    );
    setFormRegionId(matchedReg?.id ?? regionOptions[0]?.id ?? "");
    setFormStatus(eng.status);
    setFormPassword(eng.password || "");
    setFormNotes(eng.notes || "");
    setShowPassword(false);
    setIsModalOpen(true);
  };

  // Toggle Block / Disable
  const handleToggleStatus = async (eng: Engineer) => {
    const isActive = eng.status === "Active";
    try {
      if (isActive) {
        await adminUsersService.deactivate(eng.id);
      } else {
        await adminUsersService.activate(eng.id);
      }
      const nextStatus = isActive ? "Inactive" : "Active";
      setEngineers((prev) =>
        prev.map((e) => (e.id === eng.id ? { ...e, status: nextStatus } : e))
      );
      emitToast("success", `User ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update status."
      );
    }
  };

  // Delete Engineer
  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to remove this engineer account?")) {
      try {
        await adminUsersService.remove(id);
        setEngineers((prev) => prev.filter((e) => e.id !== id));
        if (viewingEngineer?.id === id) setViewingEngineer(null);
        emitToast("success", "Engineer removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete engineer."
        );
      }
    }
  };

  // Save Engineer (Create or Update)
  const handleSaveEngineer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formEmail.trim()) {
      alert("Please provide both full name and email.");
      return;
    }

    const parts = formName.trim().split(" ");
    const inits =
      parts.length >= 2
        ? (parts[0][0] + parts[1][0]).toUpperCase()
        : formName.trim().slice(0, 2).toUpperCase();

    const regionId = formRegionId ? Number(formRegionId) : null;
    const regionLabel =
      regionOptions.find((r) => r.id === formRegionId)?.name ?? "";

    const existingNotes = formNotes.trim();
    let savedId = editingId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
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
                ...updatePayload,
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setEngineers((prev) =>
                prev.map((eng) => (eng.id === id ? { ...eng, notes: finalText } : eng))
              );
            },
          });
        },
        { targetType: "user", targetField: "notes" }
      );

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    const updatePayload: Record<string, unknown> = {
      name: formName.trim(),
      email: formEmail.trim(),
      phone: formPhone.trim() || null,
      job_title: formJobTitle || null,
      region_id: regionId,
      role: "engineer",
      status: formStatus === "Inactive" ? "inactive" : "active",
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    const createPayload: Record<string, unknown> = {
      name: formName.trim(),
      email: formEmail.trim(),
      phone: formPhone.trim() || null,
      job_title: formJobTitle || null,
      region_id: regionId,
      role: "engineer",
      temporary_password: formPassword || "Password123!",
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    try {
      if (editingId) {
        await adminUsersService.update(editingId, updatePayload);
        resolveTargetId(editingId);
        setEngineers((prev) =>
          prev.map((eng) =>
            eng.id === editingId
              ? {
                  ...eng,
                  name: formName.trim(),
                  initials: inits,
                  email: formEmail.trim(),
                  phone: formPhone.trim(),
                  jobTitle: formJobTitle,
                  region: regionLabel,
                  status: formStatus,
                  notes: initialDisplayNotes,
                }
              : eng
          )
        );
        emitToast("success", "Engineer updated.");
      } else {
        const res = await adminUsersService.create(createPayload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newEng: Engineer = {
          id: savedId,
          name: formName.trim(),
          initials: inits,
          avatarBg: AVATAR_COLORS[engineers.length % AVATAR_COLORS.length],
          region: regionLabel,
          email: formEmail.trim(),
          phone: formPhone.trim(),
          jobTitle: formJobTitle,
          status: formStatus,
          performance: "Top performance",
          notes: initialDisplayNotes,
        };
        setEngineers((prev) => [newEng, ...prev]);
        emitToast("success", "Engineer created.");
      }

      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save engineer."
      );
    }
  };

  // Export
  const handleExport = () => {
    if (!exporting) {
      void startExport(
        () => adminUsersService.export(),
        () =>
          downloadCsvFile(
            `ViewTec_Team_Export_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Name", "Email", "Phone", "Region", "Job Title", "Status", "Performance", "Notes"],
            filteredEngineers.map((eng) => [
              eng.name,
              eng.email,
              eng.phone,
              eng.region,
              eng.jobTitle,
              eng.status,
              eng.performance,
              eng.notes ?? "",
            ])
          )
      );
    }
  };

  return (
    <div className={styles.container}>
      {/* ================= PAGE HEADER ================= */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Team Overview</h1>
         
        </div>

        <div className={styles.headerActions}>
          <button type="button" className={styles.exportBtn} onClick={handleExport} disabled={exporting}>
            <FontAwesomeIcon icon={faFileExport} />
            <span>{exporting ? "Exporting..." : "Export report"}</span>
          </button>
          <button type="button" className={styles.addBtn} onClick={handleOpenAdd}>
            <FontAwesomeIcon icon={faPlus} />
            <span>Add Engineer</span>
          </button>
        </div>
      </div>

      

      {/* ================= FILTER & SEARCH BAR ================= */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          <div className={styles.searchBox}>
            <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search engineers, email..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.filterRight}>
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Pending">Pending</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={perfFilter}
              onChange={(e) => setPerfFilter(e.target.value)}
            >
              <option value="all">Top performance</option>
              <option value="Top performance">Top performance only</option>
              <option value="Average">Average</option>
              <option value="Under review">Under review</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>
        </div>
      </div>

      {/* ================= ENGINEERS TABLE CARD ================= */}
      <div className={styles.tableCard}>
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead className={styles.thead}>
              <tr>
                <th className={styles.th} style={{ width: "32%" }}>
                  ENGINEER
                </th>
                <th className={styles.th} style={{ width: "34%" }}>
                  EMAIL
                </th>
                <th className={styles.th} style={{ width: "20%" }}>
                  PHONE
                </th>
                <th className={`${styles.th} ${styles.thActions}`} style={{ width: "14%" }}>
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredEngineers.map((eng) => (
                <tr key={eng.id} className={styles.tr}>
                  {/* Engineer Name, Avatar & Region */}
                  <td className={styles.td}>
                    <div className={styles.engineerCell}>
                      <div className={styles.avatarCircle} style={{ backgroundColor: eng.avatarBg }}>
                        {eng.initials}
                      </div>
                      <div className={styles.engineerMeta}>
                        <span className={styles.engineerName}>{eng.name}</span>
                        <span className={styles.engineerRegion}>{eng.region}</span>
                      </div>
                    </div>
                  </td>

                  {/* Email */}
                  <td className={styles.td}>
                    <span className={styles.emailText}>{eng.email}</span>
                  </td>

                  {/* Phone */}
                  <td className={styles.td}>
                    <span className={styles.phoneText}>{eng.phone}</span>
                  </td>

                  {/* Actions (View, Edit, Block, Delete) */}
                  <td className={styles.td}>
                    <div className={styles.actionsCell}>
                      <Link
                        href={`/team/details?id=${eng.id}`}
                        className={styles.actionBtn}
                        title="View profile & schedule"
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </Link>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.actionBtnEdit}`}
                        title="Permissions"
                        aria-label="Permissions"
                        onClick={() => void handleOpenPermissions(eng)}
                      >
                        <FontAwesomeIcon icon={faShieldHalved} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.actionBtnEdit}`}
                        title="Edit engineer"
                        onClick={() => handleOpenEdit(eng)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.actionBtnBlock}`}
                        title={eng.status === "Active" ? "Disable account" : "Activate account"}
                        onClick={() => handleToggleStatus(eng)}
                      >
                        <FontAwesomeIcon
                          icon={faXmark}
                          style={{ color: eng.status === "Inactive" ? "#dc2626" : undefined }}
                        />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.actionBtnDelete}`}
                        title="Remove engineer"
                        onClick={() => handleDelete(eng.id)}
                      >
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.tableFooter}>
          <span>
            Showing {filteredEngineers.length} of {engineers.length} engineers
          </span>
        </div>
      </div>

      {/* ================= ADD / EDIT ENGINEER MODAL ================= */}
      {isModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingId ? "Edit Engineer" : "Add Engineer"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Create a field engineer workspace and assign their region — the account can sign in immediately.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsModalOpen(false)}
                aria-label="Close"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveEngineer} className={styles.modalForm}>
              <div className={styles.formGrid}>
                {/* Full name * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Full name <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Omar Khaled"
                    className={styles.input}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                {/* Email * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Email <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@viewtec.com.eg"
                    className={styles.input}
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                  />
                </div>

                {/* Phone */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Phone</label>
                  <input
                    type="text"
                    placeholder="+20 1xx xxx xxxx"
                    className={styles.input}
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                  />
                </div>

                {/* Job title */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Job title</label>
                  <input
                    type="text"
                    list="team-job-titles-list"
                    placeholder="e.g. Field Engineer"
                    className={styles.input}
                    value={formJobTitle}
                    onChange={(e) => setFormJobTitle(e.target.value)}
                  />
                  <datalist id="team-job-titles-list">
                    {JOB_TITLES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                {/* Region */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Region</label>
                  <div className={styles.filterSelectWrapper}>
                    <select
                      className={styles.input}
                      style={{ width: "100%", paddingRight: "32px" }}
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
                </div>

                {/* Account status */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Account status</label>
                  <div className={styles.filterSelectWrapper}>
                    <select
                      className={styles.input}
                      style={{ width: "100%", paddingRight: "32px" }}
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as Engineer["status"])}
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Pending">Pending</option>
                    </select>

                  </div>
                </div>

                {/* Temporary password (Full Width) */}
                <div className={styles.formFieldFull}>
                  <label className={styles.formLabel}>Temporary password</label>
                  <div className={styles.passwordWrapper}>
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Set an initial password"
                      className={styles.passwordInput}
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.passwordToggle}
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                          <line x1="2" y1="2" x2="22" y2="22" />
                        </svg>
                      ) : (
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      )}
                    </button>
                  </div>
                  <span className={styles.helperText}>
                    The engineer is asked to change it on first sign-in.
                  </span>
                </div>

                {/* Notes (Full Width) */}
                <div className={styles.formFieldFull}>
                  <label className={styles.formLabel}>Notes</label>
                  <div className={styles.notesWrapper}>
                    <textarea
                      placeholder="Coverage, specialties, onboarding notes..."
                      className={styles.textarea}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                    />
                    <VoiceRecorderButton
                      context="users.notes"
                      className={styles.micIcon}
                      onTranscript={(t) =>
                        setFormNotes((prev) => (prev ? `${prev}\n${t}` : t))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Save engineer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= PERMISSIONS MODAL ================= */}
      {permEngineer && (
        <div className={styles.modalOverlay} onClick={() => setPermEngineer(null)}>
          <div
            className={styles.modalContent}
            style={{ maxWidth: "620px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Engineer Permissions</h2>
                <p className={styles.modalSubtitle}>
                  Configure module access and installment collection authority for{" "}
                  <strong>{permEngineer.name}</strong>
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setPermEngineer(null)}
                aria-label="Close"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleSavePermissions} className={styles.modalForm}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  maxHeight: "360px",
                  overflowY: "auto",
                  paddingRight: "4px",
                }}
              >
                {WORKSPACE_MODULES.map((mod) => {
                  const level = permModules[mod.key] ?? "view_and_edit";
                  return (
                    <div
                      key={mod.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#f8fafc",
                        gap: "12px",
                      }}
                    >
                      <span style={{ fontSize: "13.5px", fontWeight: 600, color: "#0f172a" }}>
                        {mod.label}
                      </span>
                      <div
                        style={{
                          display: "inline-flex",
                          background: "#e2e8f0",
                          padding: "3px",
                          borderRadius: "8px",
                          gap: "3px",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPermModules((prev) => ({ ...prev, [mod.key]: "view_only" }))
                          }
                          style={{
                            border: "none",
                            borderRadius: "6px",
                            padding: "5px 10px",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                            backgroundColor: level === "view_only" ? "#ffffff" : "transparent",
                            color: level === "view_only" ? "#0f172a" : "#64748b",
                            boxShadow:
                              level === "view_only" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                          }}
                        >
                          View Only
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPermModules((prev) => ({ ...prev, [mod.key]: "view_and_edit" }))
                          }
                          style={{
                            border: "none",
                            borderRadius: "6px",
                            padding: "5px 10px",
                            fontSize: "12px",
                            fontWeight: 600,
                            cursor: "pointer",
                            backgroundColor:
                              level === "view_and_edit" ? "#059669" : "transparent",
                            color: level === "view_and_edit" ? "#ffffff" : "#64748b",
                          }}
                        >
                          View & Edit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  border: "1px solid #bbf7d0",
                  backgroundColor: "#f0fdf4",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                }}
              >
                <div>
                  <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#065f46" }}>
                    Financial Permissions
                  </div>
                  <div style={{ fontSize: "13px", color: "#0f172a", marginTop: "2px" }}>
                    Allow marking installments &amp; recording payments as paid
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={permCanMarkPaid}
                  onChange={(e) => setPermCanMarkPaid(e.target.checked)}
                  style={{ width: "18px", height: "18px", accentColor: "#059669", cursor: "pointer" }}
                />
              </div>

              <div className={styles.modalFooter} style={{ marginTop: "16px" }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setPermEngineer(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn} disabled={savingPerms}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>{savingPerms ? "Saving..." : "Save permissions"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW PROFILE MODAL ================= */}
      {viewingEngineer && (
        <div className={styles.modalOverlay} onClick={() => setViewingEngineer(null)}>
          <div
            className={styles.modalContent}
            style={{ maxWidth: "500px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div
                  className={styles.avatarCircle}
                  style={{
                    backgroundColor: viewingEngineer.avatarBg,
                    width: "44px",
                    height: "44px",
                    fontSize: "16px",
                  }}
                >
                  {viewingEngineer.initials}
                </div>
                <div>
                  <h3 className={styles.modalTitle}>{viewingEngineer.name}</h3>
                  <p className={styles.modalSubtitle}>
                    {viewingEngineer.jobTitle} · {viewingEngineer.region}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setViewingEngineer(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px", paddingTop: "8px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  background: "#f8fafc",
                  borderRadius: "8px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>EMAIL</span>
                <span style={{ fontSize: "13px", color: "#0f172a", fontWeight: 600 }}>
                  {viewingEngineer.email}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  background: "#f8fafc",
                  borderRadius: "8px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>PHONE</span>
                <span style={{ fontSize: "13px", color: "#0f172a", fontWeight: 600 }}>
                  {viewingEngineer.phone}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  background: "#f8fafc",
                  borderRadius: "8px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                  ACCOUNT STATUS
                </span>
                <span
                  style={{
                    fontSize: "12px",
                    color: viewingEngineer.status === "Active" ? "#059669" : "#dc2626",
                    fontWeight: 700,
                  }}
                >
                  {viewingEngineer.status}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  background: "#f8fafc",
                  borderRadius: "8px",
                }}
              >
                <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                  PERFORMANCE
                </span>
                <span style={{ fontSize: "12px", color: "#0284c7", fontWeight: 700 }}>
                  {viewingEngineer.performance}
                </span>
              </div>
              {viewingEngineer.notes && (
                <div style={{ padding: "10px 14px", background: "#f8fafc", borderRadius: "8px" }}>
                  <div
                    style={{
                      fontSize: "11px",
                      color: "#64748b",
                      fontWeight: 700,
                      marginBottom: "4px",
                    }}
                  >
                    NOTES
                  </div>
                  <div style={{ fontSize: "13px", color: "#334155" }}>{viewingEngineer.notes}</div>
                </div>
              )}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setViewingEngineer(null)}
              >
                Close
              </button>
              <button
                type="button"
                className={styles.saveBtn}
                onClick={() => {
                  const eng = viewingEngineer;
                  setViewingEngineer(null);
                  handleOpenEdit(eng);
                }}
              >
                <FontAwesomeIcon icon={faPen} />
                <span>Edit Profile</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
