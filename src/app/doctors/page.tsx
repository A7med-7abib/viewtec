"use client";

import React, { useState, useMemo, useEffect } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faChevronDown,
  faPlus,
  faFileExport,
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./doctors.module.css";
import {
  ApiRequestError,
  centersService,
  doctorsService,
  emitToast,
  extractLookupNames,
  extractName,
  getCenterDisplayLabel,
  mapDoctorFromApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canEditModule, canPerformAction } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { downloadCsvFile } from "@/lib/csvExport";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

interface WorkplaceEntry {
  name: string;
  days: string[];
}

interface Doctor {
  id: string;
  name: string;
  initials: string;
 
  location: string;
  governorate: string;
  specialization: string;
  phone: string;
  workplaces: WorkplaceEntry[];
  notes: string;
}

const allWeekDays = ["Sa", "Su", "Mo", "Tu", "We", "Th", "Fr"];

function getSpecBadgeStyle(spec: string) {
  switch (spec) {
    case "Cataract & Refractive":
      return {
        backgroundColor: "#e8f8f0",
        color: "#059669",
        border: "1px solid #bbf7d0",
      };
    case "Retina":
      return {
        backgroundColor: "#f5f3ff",
        color: "#7c3aed",
        border: "1px solid #ddd6fe",
      };
    case "Glaucoma":
      return {
        backgroundColor: "#fff7ed",
        color: "#ea580c",
        border: "1px solid #fed7aa",
      };
    case "Pediatric Ophthalmology":
      return {
        backgroundColor: "#eff6ff",
        color: "#2563eb",
        border: "1px solid #bfdbfe",
      };
    case "Cornea":
      return {
        backgroundColor: "#ecfeff",
        color: "#0891b2",
        border: "1px solid #a5f3fc",
      };
    case "Oculoplastics":
      return {
        backgroundColor: "#fff1f2",
        color: "#e11d48",
        border: "1px solid #fecdd3",
      };
    default:
      return {
        backgroundColor: "#f1f5f9",
        color: "#475569",
        border: "1px solid #e2e8f0",
      };
  }
}

export default function DoctorsPage() {
  const { lookups, user } = useAuth();
  const canEditDoctors = canEditModule(user, "doctors");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();

  const availableSpecializations = useMemo(
    () => extractLookupNames(lookups?.doctor_specializations),
    [lookups?.doctor_specializations]
  );

  const availableGovernorates = useMemo(
    () => extractLookupNames(lookups?.governorates),
    [lookups?.governorates]
  );

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  useRealtimeRefresh(["doctors", "centers"], () => setRealtimeTick((t) => t + 1));
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const { exporting, startExport } = useAsyncExport();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGov, setSelectedGov] = useState("all");
  const [selectedSpec, setSelectedSpec] = useState("all");
  const [selectedWorkplace, setSelectedWorkplace] = useState("all");

  useEffect(() => {
    let active = true;
    Promise.all([
      doctorsService.list({ per_page: 50 }),
      centersService.list({ per_page: 100 }).catch(() => ({ data: [] })),
    ])
      .then(([res, centersRes]) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setDoctors(rows.map((d) => mapDoctorFromApi(d as Record<string, unknown>)));
        if (Array.isArray(centersRes.data)) {
          setCenterRecords(centersRes.data as Array<Record<string, unknown>>);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load doctors."
        );
      });
    return () => {
      active = false;
    };
  }, [realtimeTick]);

  useEffect(() => {
    return resumePendingForTargetType(
      "doctor",
      (targetId) => {
        setDoctors((prev) =>
          prev.map((d) =>
            d.id === targetId && !d.notes
              ? { ...d, notes: "Transcribing voice note..." }
              : d
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await doctorsService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setDoctors((prev) =>
            prev.map((d) => (d.id === targetId ? { ...d, notes: freshText } : d))
          );
        } catch {
          setDoctors((prev) =>
            prev.map((d) => (d.id === targetId ? { ...d, notes: transcript } : d))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formSpec, setFormSpec] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [formWorkplaces, setFormWorkplaces] = useState<WorkplaceEntry[]>([
    { name: "", days: [] },
  ]);
  const [openWorkplaceIdx, setOpenWorkplaceIdx] = useState<number | null>(null);
  const [formNotes, setFormNotes] = useState("");

  const centerChoices = useMemo(() => {
    const raw = (
      Array.isArray(lookups?.centers) && lookups.centers.length > 0
        ? lookups.centers
        : centerRecords
    ) as Array<Record<string, unknown>>;
    return raw
      .map((c) => ({
        id: Number(c.id ?? 0),
        name: String(c.name ?? ""),
        label: getCenterDisplayLabel(c),
      }))
      .filter((c) => c.id > 0 && c.label);
  }, [lookups, centerRecords]);

  // Derived Governorates from matched backend centers
  const derivedGovernorates = useMemo(() => {
    const list: string[] = [];
    formWorkplaces.forEach((wp) => {
      const needle = wp.name.trim().toLowerCase();
      if (!needle) return;
      const matched = centerRecords.find((c) => {
        const cname = String(c.name ?? "").toLowerCase();
        const disp = getCenterDisplayLabel(c).toLowerCase();
        return (
          disp === needle ||
          cname === needle ||
          disp.includes(needle) ||
          cname.includes(needle) ||
          needle.includes(cname)
        );
      });
      if (matched) {
        const govName = extractName(matched.governorate, "");
        if (govName && !list.includes(govName)) {
          list.push(govName);
        }
      }
    });
    return list.length > 0 ? list.join(" · ") : "";
  }, [formWorkplaces, centerRecords]);

  // Unique workplaces for dropdown filter
  const allUniqueWorkplaces = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => d.workplaces.forEach((w) => set.add(w.name)));
    return Array.from(set);
  }, [doctors]);

  // Filtered Doctors list
  const filteredDoctors = useMemo(() => {
    return doctors.filter((doc) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        doc.name.toLowerCase().includes(search) ||
        doc.phone.includes(search) ||
        doc.specialization.toLowerCase().includes(search) ||
        doc.workplaces.some((w) => w.name.toLowerCase().includes(search));

      const matchGov =
        selectedGov === "all" ||
        doc.governorate.toLowerCase() === selectedGov.toLowerCase() ||
        doc.location.toLowerCase().includes(selectedGov.toLowerCase());

      const matchSpec =
        selectedSpec === "all" || doc.specialization === selectedSpec;

      const matchWp =
        selectedWorkplace === "all" ||
        doc.workplaces.some((w) => w.name === selectedWorkplace);

      return matchSearch && matchGov && matchSpec && matchWp;
    });
  }, [doctors, searchTerm, selectedGov, selectedSpec, selectedWorkplace]);

  const handleOpenAddModal = () => {
    setEditingDoctorId(null);
    setFormName("");
    setFormSpec(availableSpecializations[0] ?? "");
    setFormPhone("");
    setPhoneError(null);
    setFormWorkplaces([{ name: "", days: [] }]);
    setFormNotes("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (doc: Doctor) => {
    setEditingDoctorId(doc.id);
    setFormName(doc.name);
    setFormSpec(doc.specialization || availableSpecializations[0] || "");
    setFormPhone(doc.phone);
    setPhoneError(null);
    setFormWorkplaces(
      doc.workplaces.length > 0
        ? doc.workplaces.map((w) => {
            const matched = centerRecords.find((c) => {
              const cname = String(c.name ?? "").toLowerCase();
              const disp = getCenterDisplayLabel(c).toLowerCase();
              const wname = w.name.trim().toLowerCase();
              return disp === wname || cname === wname;
            });
            return {
              name: matched ? getCenterDisplayLabel(matched) : w.name,
              days: [...w.days],
            };
          })
        : [{ name: "", days: [] }]
    );
    setFormNotes(doc.notes || "");
    setIsModalOpen(true);
  };

  const handleAddWorkplace = () => {
    setFormWorkplaces([...formWorkplaces, { name: "", days: [] }]);
  };

  const handleRemoveWorkplace = (index: number) => {
    if (formWorkplaces.length > 1) {
      setFormWorkplaces(formWorkplaces.filter((_, i) => i !== index));
    }
  };

  const handleWorkplaceNameChange = (index: number, val: string) => {
    const updated = [...formWorkplaces];
    updated[index].name = val;
    setFormWorkplaces(updated);
  };

  const handleToggleDay = (index: number, day: string) => {
    const updated = [...formWorkplaces];
    const curDays = updated[index].days;
    if (curDays.includes(day)) {
      updated[index].days = curDays.filter((d) => d !== day);
    } else {
      updated[index].days = [...curDays, day];
    }
    setFormWorkplaces(updated);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const cleanWorkplaces = formWorkplaces.filter((w) => w.name.trim() !== "");

    const doctorName = formName.startsWith("Dr.") ? formName : `Dr. ${formName}`;
    const specId = resolveLookupId(
      lookups?.doctor_specializations as Array<Record<string, unknown>> | undefined,
      formSpec,
      1
    );

    const apiWorkplaces: Array<{ center_id: number; days: string[] }> = [];
    for (const wp of cleanWorkplaces) {
      const q = wp.name.trim().toLowerCase();
      const exact = centerChoices.find(
        (c) => c.label.toLowerCase() === q || c.name.toLowerCase() === q
      );
      if (!exact) {
        emitToast(
          "warning",
          `"${wp.name}" is not an existing center. Please choose a center from the suggestions.`
        );
        return;
      }
      apiWorkplaces.push({ center_id: exact.id, days: wp.days });
    }

    if (apiWorkplaces.length === 0) {
      emitToast("warning", "Please select at least one existing center workplace.");
      return;
    }

    const existingNotes = formNotes.trim();
    let savedId = editingDoctorId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "doctors.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const mergedNotes = existingNotes ? `${existingNotes}\n${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: mergedNotes,
            transcriptionId: tid,
            fetchRecord: (id) => doctorsService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              doctorsService.update(id, {
                ...apiPayload,
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setDoctors((prev) =>
                prev.map((d) => (d.id === id ? { ...d, notes: finalText } : d))
              );
            },
          });
        },
        { targetType: "doctor", targetField: "notes" }
      );

    const apiPayload: Record<string, unknown> = {
      name: doctorName,
      doctor_specialization_id: specId,
      phone: formPhone.trim() || null,
      notes: existingNotes || null,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };
    if (apiWorkplaces.length > 0) {
      apiPayload.workplaces = apiWorkplaces;
    }

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    try {
      if (editingDoctorId) {
        const res = await doctorsService.update(editingDoctorId, apiPayload);
        resolveTargetId(editingDoctorId);
        if (res.data) {
          const updated = {
            ...mapDoctorFromApi(res.data as Record<string, unknown>),
            notes: String(res.data.notes ?? initialDisplayNotes),
          };
          setDoctors((prev) => prev.map((d) => (d.id === editingDoctorId ? updated : d)));
        }
        emitToast("success", "Doctor updated.");
      } else {
        const res = await doctorsService.create(apiPayload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        if (res.data) {
          const created = {
            ...mapDoctorFromApi(res.data as Record<string, unknown>),
            notes: String(res.data.notes ?? initialDisplayNotes),
          };
          setDoctors([created, ...doctors]);
        }
        emitToast("success", "Doctor saved.");
      }
      setIsModalOpen(false);
      setEditingDoctorId(null);
      setFormName("");
      setFormPhone("");
      setFormNotes("");
      setFormWorkplaces([{ name: "", days: [] }]);
    } catch (err) {
      savedId = "";
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors?.phone?.[0]) {
        setPhoneError(err.errors.phone[0]);
      }
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save doctor."
      );
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    if (confirm("Are you sure you want to remove this doctor?")) {
      try {
        await doctorsService.remove(id);
        setDoctors(doctors.filter((d) => d.id !== id));
        emitToast("success", "Doctor removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete doctor."
        );
      }
    }
  };

  const handleExport = () => {
    if (!exporting) {
      void startExport(
        () => doctorsService.export(),
        () =>
          downloadCsvFile(
            `ViewTec_Doctors_Export_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Name", "Specialization", "Governorate", "Phone", "Workplaces", "Notes"],
            filteredDoctors.map((doc) => [
              doc.name,
              doc.specialization,
              doc.governorate,
              doc.phone,
              doc.workplaces
                .map((w) => (w.days.length > 0 ? `${w.name} (${w.days.join(", ")})` : w.name))
                .join(" | "),
              doc.notes,
            ])
          )
      );
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Doctor Data</h1>
        </div>

        <div className={styles.headerActions}>
          {canPerformAction(user, "doctors", "view") && (
            <button
              type="button"
              className={styles.exportBtn}
              onClick={handleExport}
              disabled={exporting}
            >
              <FontAwesomeIcon icon={faFileExport} />
              <span>{exporting ? "Exporting..." : "Export"}</span>
            </button>
          )}
          {canEditDoctors && (
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Add Doctor</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          {/* Search box */}
          <div className={styles.searchBox}>
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className={styles.searchIcon}
            />
            <input
              type="text"
              placeholder="Search doctors, phones, workplaces..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Governorate Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedGov}
              onChange={(e) => setSelectedGov(e.target.value)}
            >
              <option value="all">All governorates</option>
              {availableGovernorates.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Specialization Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedSpec}
              onChange={(e) => setSelectedSpec(e.target.value)}
            >
              <option value="all">All specializations</option>
              {availableSpecializations.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Workplaces Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedWorkplace}
              onChange={(e) => setSelectedWorkplace(e.target.value)}
            >
              <option value="all">All workplaces</option>
              {allUniqueWorkplaces.map((wp) => (
                <option key={wp} value={wp}>
                  {wp}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>
        </div>

        <div className={styles.countText}>
          {filteredDoctors.length} doctors
        </div>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th} style={{ width: "22%" }}>
                DOCTOR
              </th>
              <th className={styles.th} style={{ width: "16%" }}>
                SPECIALIZATION
              </th>
              <th className={styles.th} style={{ width: "14%" }}>
                PHONE
              </th>
              <th className={styles.th} style={{ width: "24%" }}>
                WORKPLACES & DAYS
              </th>
              <th className={styles.th} style={{ width: "16%" }}>
                NOTES
              </th>
              <th
                className={`${styles.th} ${styles.thAction}`}
                style={{ width: "8%" }}
              >
                ACTIONS
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredDoctors.map((doc) => (
              <tr key={doc.id} className={styles.tr}>
                {/* Doctor Name & Initials */}
                <td className={styles.td}>
                  <div className={styles.doctorCell}>
                   
                    <div className={styles.doctorMeta}>
                      <span className={styles.doctorName}>{doc.name}</span>
                      <span className={styles.doctorLocation}>
                        {doc.location}
                      </span>
                    </div>
                  </div>
                </td>

                {/* Specialization */}
                <td className={styles.td}>
                  <span
                    className={styles.specBadge}
                    style={getSpecBadgeStyle(doc.specialization)}
                  >
                    {doc.specialization}
                  </span>
                </td>

                {/* Phone */}
                <td className={styles.td}>
                  <span className={styles.phoneCell}>{doc.phone}</span>
                </td>

                {/* Workplaces & Days */}
                <td className={styles.td}>
                  <div className={styles.workplacesList}>
                    {doc.workplaces.map((wp, idx) => (
                      <div key={idx} className={styles.workplaceCard}>
                        <span className={styles.workplaceTitle}>{wp.name}</span>
                        <div className={styles.daysGroup}>
                          {wp.days.length > 0 ? (
                            wp.days.map((day) => (
                              <span key={day} className={styles.dayPill}>
                                {day}
                              </span>
                            ))
                          ) : (
                            <span style={{ fontSize: 11.5, color: "#94a3b8" }}>
                              No specific days
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </td>

                {/* Notes */}
                <td className={styles.td}>
                  <div className={styles.notesCell}>{doc.notes}</div>
                </td>

                {/* Actions */}
                <td className={styles.td}>
                  {canEditDoctors && (
                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        title="Edit Doctor"
                        onClick={() => handleOpenEditModal(doc)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.deleteBtn}`}
                        title="Delete Doctor"
                        onClick={() => handleDeleteDoctor(doc.id)}
                      >
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ADD DOCTOR MODAL (Matching Image 2) */}
      {isModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingDoctorId ? "Edit Doctor" : "Add Doctor"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Register a doctor and assign every workplace they practice at,
                  with visiting days.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsModalOpen(false)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveDoctor}>
              <div className={styles.formGrid}>
                {/* Full name */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Full name <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Dr. First Last"
                    className={styles.input}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                  />
                </div>

                {/* Specialization */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Specialization <span className={styles.requiredStar}>*</span>
                  </label>
                  <select
                    className={styles.input}
                    value={formSpec}
                    onChange={(e) => setFormSpec(e.target.value)}
                  >
                    {availableSpecializations.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Phone */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Phone</label>
                  <input
                    type="text"
                    placeholder="+20 1xx xxx xxxx"
                    className={styles.input}
                    value={formPhone}
                    onChange={(e) => {
                      setFormPhone(e.target.value);
                      setPhoneError(null);
                    }}
                  />
                  {phoneError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {phoneError}
                    </span>
                  )}
                </div>

                {/* Governorates */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Governorates</label>
                  <input
                    type="text"
                    disabled
                    placeholder="—"
                    value={derivedGovernorates || "—"}
                    className={`${styles.input} ${styles.inputDisabled}`}
                  />
                  <span className={styles.helperText}>
                    Derived automatically from the workplaces below.
                  </span>
                </div>
              </div>

              {/* Workplaces & Visiting Days */}
              <div className={styles.workplacesSection} style={{ marginTop: "20px" }}>
                <div className={styles.sectionHeaderRow}>
                  <span className={styles.sectionHeading}>
                    WORKPLACES & VISITING DAYS <span className={styles.requiredStar}>*</span>
                  </span>
                  <button
                    type="button"
                    className={styles.addWorkplaceBtn}
                    onClick={handleAddWorkplace}
                  >
                    + Add another workplace
                  </button>
                </div>

                <div className={styles.workplaceFormList}>
                  {formWorkplaces.map((wp, idx) => {
                    const query = wp.name.trim().toLowerCase();
                    const filteredCenters = query
                      ? centerChoices.filter(
                          (c) =>
                            c.label.toLowerCase().includes(query) ||
                            c.name.toLowerCase().includes(query)
                        )
                      : centerChoices;
                    const showSuggestions = openWorkplaceIdx === idx;
                    return (
                      <div key={idx} className={styles.workplaceFormItem}>
                        <div className={styles.workplaceInputRow}>
                          <div style={{ position: "relative", flex: 1 }}>
                            <input
                              type="text"
                              required={idx === 0}
                              autoComplete="off"
                              className={styles.input}
                              style={{ width: "100%" }}
                              placeholder="Type to search existing centers..."
                              value={wp.name}
                              onFocus={() => setOpenWorkplaceIdx(idx)}
                              onBlur={() =>
                                setTimeout(
                                  () =>
                                    setOpenWorkplaceIdx((cur) =>
                                      cur === idx ? null : cur
                                    ),
                                  150
                                )
                              }
                              onChange={(e) => {
                                handleWorkplaceNameChange(idx, e.target.value);
                                setOpenWorkplaceIdx(idx);
                              }}
                            />
                            {showSuggestions && (
                              <div
                                role="listbox"
                                style={{
                                  position: "absolute",
                                  top: "calc(100% + 4px)",
                                  insetInlineStart: 0,
                                  insetInlineEnd: 0,
                                  maxHeight: 210,
                                  overflowY: "auto",
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  borderRadius: 10,
                                  boxShadow: "0 10px 24px rgba(15, 23, 42, 0.12)",
                                  zIndex: 50,
                                  padding: 4,
                                }}
                              >
                                {filteredCenters.length > 0 ? (
                                  filteredCenters.map((c) => (
                                    <button
                                      key={c.id}
                                      type="button"
                                      role="option"
                                      aria-selected={wp.name === c.label}
                                      style={{
                                        width: "100%",
                                        textAlign: "start",
                                        border: "none",
                                        background:
                                          wp.name === c.label ? "#ecfdf5" : "transparent",
                                        color: wp.name === c.label ? "#047857" : "#0f172a",
                                        fontSize: 13,
                                        padding: "8px 10px",
                                        borderRadius: 7,
                                        cursor: "pointer",
                                      }}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleWorkplaceNameChange(idx, c.label);
                                        setOpenWorkplaceIdx(null);
                                      }}
                                    >
                                      {c.label}
                                    </button>
                                  ))
                                ) : (
                                  <div
                                    style={{
                                      padding: "8px 10px",
                                      fontSize: 12.5,
                                      color: "#64748b",
                                    }}
                                  >
                                    No matching existing center found.
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {formWorkplaces.length > 1 && (
                            <button
                              type="button"
                              className={styles.removeWorkplaceBtn}
                              onClick={() => handleRemoveWorkplace(idx)}
                              title="Remove workplace"
                            >
                              <FontAwesomeIcon icon={faTrashCan} />
                            </button>
                          )}
                        </div>

                        {/* Day Toggles */}
                        <div className={styles.daySelector}>
                          {allWeekDays.map((day) => {
                            const isActive = wp.days.includes(day);
                            return (
                              <button
                                key={day}
                                type="button"
                                className={`${styles.dayButton} ${
                                  isActive ? styles.dayButtonActive : ""
                                }`}
                                onClick={() => handleToggleDay(idx, day)}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Notes */}
              <div className={styles.formField} style={{ marginTop: "18px" }}>
                <label className={styles.formLabel}>Notes</label>
                <div className={styles.notesWrapper}>
                  <textarea
                    placeholder="Preferences, best visit times, decision influence..."
                    className={styles.textarea}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="doctors.notes"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setFormNotes((prev) => (prev ? `${prev}\n${t}` : t))
                    }
                  />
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
                  <span>Save doctor</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
