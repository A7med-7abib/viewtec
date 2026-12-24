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
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
  faTruckFast,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./visits.module.css";
import {
  ApiRequestError,
  centersService,
  emitToast,
  extractEnumOptions,
  extractLookupNames,
  formatMonthYear,
  getCenterDisplayLabel,
  makeInitials,
  mapVisitFromApi,
  mapVisitTypeToApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
  visitsService,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

interface VisitItem {
  id: string;
  date: string;
  rawDate?: string;
  monthYear: string;
  center: string;
  productId?: number | null;
  device: string;
  deviceLabel?: string;
  visitType:
    | "First Time"
    | "Check Device"
    | "Collection"
    | "Demo"
    | "Follow-up"
    | "Delivery";
  visitTypeValue?: string;
  visitTypeLabel?: string;
  engineer: {
    name: string;
    initials: string;
    bg: string;
  };
  notes: string;
}

const DEFAULT_VISIT_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "first_time", label: "First Time" },
  { value: "follow_up", label: "Follow-up" },
  { value: "check_device", label: "Check Device" },
  { value: "collection", label: "Collection" },
  { value: "demo", label: "Demo" },
  { value: "delivery", label: "Delivery" },
];

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function VisitsPage() {
  const { lookups, user } = useAuth();
  const canEditVisits = canEditModule(user, "visits");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [visits, setVisits] = useState<VisitItem[]>([]);
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  useRealtimeRefresh(["visits", "centers", "products"], () =>
    setRealtimeTick((t) => t + 1)
  );

  const effectiveCenterRecords = useMemo(
    () =>
      centerRecords.length > 0
        ? centerRecords
        : ((lookups?.centers ?? []) as Array<Record<string, unknown>>),
    [centerRecords, lookups?.centers]
  );

  const centerOptions = useMemo(
    () =>
      effectiveCenterRecords
        .map((c) => ({
          id: String(c.id ?? ""),
          label: getCenterDisplayLabel(c),
        }))
        .filter((opt) => Boolean(opt.label)),
    [effectiveCenterRecords]
  );

  const centerList = useMemo(
    () => centerOptions.map((opt) => opt.label),
    [centerOptions]
  );
  const deviceList = useMemo(
    () => extractLookupNames(lookups?.products),
    [lookups?.products]
  );
  const engineerList = useMemo(() => {
    const names = extractLookupNames(lookups?.engineers);
    return names.map((name) => ({
      name,
      raw: name,
      initials: makeInitials(name, "EN"),
      bg: "#059669",
    }));
  }, [lookups?.engineers]);
  const monthList = useMemo(
    () => Array.from(new Set(visits.map((v) => v.monthYear).filter(Boolean))),
    [visits]
  );

  const visitTypeOptions = useMemo(() => {
    const fromEnum = extractEnumOptions(lookups?.enums?.visit_types).filter(
      (o) => o.value !== "presentation"
    );
    return fromEnum.length > 0 ? fromEnum : DEFAULT_VISIT_TYPE_OPTIONS;
  }, [lookups?.enums?.visit_types]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedEngineer, setSelectedEngineer] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null);

  // Form Fields
  const [formCenter, setFormCenter] = useState("");
  const [formDevice, setFormDevice] = useState("");
  const [formEngineerName, setFormEngineerName] = useState("");
  const [formDate, setFormDate] = useState(() => getTodayIso());
  const [formType, setFormType] = useState<string>("first_time");
  const [formNotes, setFormNotes] = useState("");
  const [notesSource, setNotesSource] = useState<"typed" | "voice">("typed");

  useEffect(() => {
    let active = true;
    Promise.all([
      visitsService.list({ per_page: 50 }),
      centersService.list({ per_page: 100 }).catch(() => ({ data: [] })),
    ])
      .then(([res, centersRes]) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setVisits(rows.map((v, idx) => mapVisitFromApi(v as Record<string, unknown>, idx)));
        if (Array.isArray(centersRes.data)) {
          setCenterRecords(centersRes.data as Array<Record<string, unknown>>);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load visits."
        );
      });
    return () => {
      active = false;
    };
  }, [realtimeTick]);

  useEffect(() => {
    return resumePendingForTargetType(
      "visit",
      (targetId) => {
        setVisits((prev) =>
          prev.map((v) =>
            v.id === targetId && !v.notes
              ? { ...v, notes: "Transcribing voice note..." }
              : v
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await visitsService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setVisits((prev) =>
            prev.map((v) => (v.id === targetId ? { ...v, notes: freshText } : v))
          );
        } catch {
          setVisits((prev) =>
            prev.map((v) => (v.id === targetId ? { ...v, notes: transcript } : v))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  const handleOpenAddModal = () => {
    setEditingVisitId(null);
    setFormCenter("");
    setFormDevice("");
    setFormEngineerName(user?.name || engineerList[0]?.name || "");
    setFormDate(getTodayIso());
    setFormType(visitTypeOptions[0]?.value ?? "first_time");
    setFormNotes("");
    setNotesSource("typed");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (visit: VisitItem) => {
    setEditingVisitId(visit.id);
    setFormCenter(
      centerList.find((c) => c.includes(visit.center)) || visit.center
    );
    setFormDevice(
      visit.productId === null || !visit.device || visit.device === "None" || visit.device === "بدون جهاز"
        ? ""
        : visit.device
    );
    const eng = engineerList.find((e) => e.raw === visit.engineer.name);
    setFormEngineerName(eng ? eng.name : visit.engineer.name || engineerList[0]?.name || "");
    setFormDate(visit.rawDate || getTodayIso());
    setFormType(visit.visitTypeValue || mapVisitTypeToApi(visit.visitType));
    setFormNotes(visit.notes);
    setNotesSource("typed");
    setIsModalOpen(true);
  };

  const handleDeleteVisit = async (id: string) => {
    if (confirm("Are you sure you want to remove this visit?")) {
      try {
        await visitsService.remove(id);
        setVisits(visits.filter((v) => v.id !== id));
        emitToast("success", "Visit removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete visit."
        );
      }
    }
  };

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formatDateStr = (dateInput: string) => {
      try {
        const d = new Date(dateInput);
        if (isNaN(d.getTime())) return dateInput;
        return d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      } catch {
        return dateInput;
      }
    };

    const selectedEngObj =
      engineerList.find((e) => e.name === formEngineerName) || {
        name: formEngineerName,
        raw: formEngineerName,
        initials: makeInitials(formEngineerName || "EN", "EN"),
        bg: "#059669",
      };

    const needle = formCenter.trim().toLowerCase();
    const cleanCenterName = formCenter.split(" — ")[0].split(" (")[0].trim();
    const matchedCenter = effectiveCenterRecords.find((c) => {
      const cname = String(c.name ?? "").trim().toLowerCase();
      const disp = getCenterDisplayLabel(c).trim().toLowerCase();
      return disp === needle || cname === needle || cname === cleanCenterName.toLowerCase();
    });
    const centerId = matchedCenter
      ? Number(matchedCenter.id ?? 0)
      : resolveLookupId(effectiveCenterRecords, cleanCenterName, 0);
    if (!centerId || centerId <= 0) {
      emitToast("warning", "Please select a valid center from the list.");
      return;
    }
    const productId = formDevice.trim()
      ? resolveLookupId(
          lookups?.products as Array<Record<string, unknown>> | undefined,
          formDevice,
          0
        )
      : null;

    const existingNotes = formNotes.trim();
    let savedId = editingVisitId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "visits.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const mergedNotes = existingNotes ? `${existingNotes}\n${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: mergedNotes,
            transcriptionId: tid,
            fetchRecord: (id) => visitsService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              visitsService.update(id, {
                ...basePayload,
                notes: finalText,
                notes_source: "voice",
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setVisits((prev) =>
                prev.map((v) => (v.id === id ? { ...v, notes: finalText } : v))
              );
            },
          });
        },
        { targetType: "visit", targetField: "notes" }
      );

    const resolvedTypeApi = mapVisitTypeToApi(formType);
    const resolvedTypeDisplay = (
      resolvedTypeApi === "delivery"
        ? "Delivery"
        : resolvedTypeApi === "follow_up"
          ? "Follow-up"
          : resolvedTypeApi === "check_device"
            ? "Check Device"
            : resolvedTypeApi === "collection"
              ? "Collection"
              : resolvedTypeApi === "demo"
                ? "Demo"
                : "First Time"
    ) as VisitItem["visitType"];
    const resolvedTypeLabel =
      visitTypeOptions.find((o) => o.value === resolvedTypeApi)?.label ?? resolvedTypeDisplay;

    const basePayload = {
      center_id: centerId,
      product_id: productId && productId > 0 ? productId : null,
      visit_date: formDate,
      type: resolvedTypeApi,
      notes: existingNotes || null,
      notes_source: hasPendingVoice ? "voice" : notesSource,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    const resolvedDeviceLabel = formDevice.trim() || "None";

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    try {
      if (editingVisitId) {
        const res = await visitsService.update(editingVisitId, basePayload);
        resolveTargetId(editingVisitId);
        const mapped = res.data
          ? mapVisitFromApi(res.data as Record<string, unknown>)
          : null;
        setVisits((prev) =>
          prev.map((v) =>
            v.id === editingVisitId
              ? mapped ?? {
                  ...v,
                  center: formCenter,
                  productId: productId && productId > 0 ? productId : null,
                  device: resolvedDeviceLabel,
                  deviceLabel: resolvedDeviceLabel,
                  date: formatDateStr(formDate),
                  rawDate: formDate,
                  monthYear: formatMonthYear(formDate),
                  visitType: resolvedTypeDisplay,
                  visitTypeValue: resolvedTypeApi,
                  visitTypeLabel: resolvedTypeLabel,
                  engineer: {
                    name: selectedEngObj.raw,
                    initials: selectedEngObj.initials,
                    bg: selectedEngObj.bg,
                  },
                  notes: initialDisplayNotes,
                }
              : v
          )
        );
        emitToast("success", "Visit updated.");
      } else {
        const res = await visitsService.create(basePayload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newVisit: VisitItem = res.data
          ? mapVisitFromApi(res.data as Record<string, unknown>)
          : {
              id: savedId,
              date: formatDateStr(formDate),
              rawDate: formDate,
              monthYear: formatMonthYear(formDate),
              center: formCenter,
              productId: productId && productId > 0 ? productId : null,
              device: resolvedDeviceLabel,
              deviceLabel: resolvedDeviceLabel,
              visitType: resolvedTypeDisplay,
              visitTypeValue: resolvedTypeApi,
              visitTypeLabel: resolvedTypeLabel,
              engineer: {
                name: selectedEngObj.raw,
                initials: selectedEngObj.initials,
                bg: selectedEngObj.bg,
              },
              notes: initialDisplayNotes,
            };
        setVisits([newVisit, ...visits]);
        emitToast("success", "Visit saved.");
      }
      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save visit."
      );
    }
  };

  // Filtered Visits
  const filteredVisits = useMemo(() => {
    return visits.filter((v) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        v.center.toLowerCase().includes(search) ||
        v.device.toLowerCase().includes(search) ||
        v.notes.toLowerCase().includes(search);

      const matchType =
        selectedType === "all" ||
        v.visitTypeValue === selectedType ||
        mapVisitTypeToApi(v.visitType) === selectedType;

      const matchEngineer =
        selectedEngineer === "all" || v.engineer.name === selectedEngineer;

      const matchMonth =
        selectedMonth === "all" || v.monthYear === selectedMonth;

      return matchSearch && matchType && matchEngineer && matchMonth;
    });
  }, [visits, searchTerm, selectedType, selectedEngineer, selectedMonth]);

  const getVisitTypeClass = (type: VisitItem["visitType"]) => {
    switch (type) {
      case "First Time":
        return styles.typeFirstTime;
      case "Check Device":
        return styles.typeCheckDevice;
      case "Collection":
        return styles.typeCollection;
      case "Demo":
        return styles.typePresentation;
      case "Follow-up":
        return styles.typeFollowUp;
      case "Delivery":
        return styles.typeDelivery;
      default:
        return styles.typeFirstTime;
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Visits</h1>
         
        </div>

        <div className={styles.headerActions}>
          {canEditVisits && (
            <button
              type="button"
              className={styles.logBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Log Visit</span>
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
              placeholder="Search center or device..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Visit Type Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              <option value="all">All visit types</option>
              {visitTypeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Engineer Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedEngineer}
              onChange={(e) => setSelectedEngineer(e.target.value)}
            >
              <option value="all">All engineers</option>
              {engineerList.map((eng) => (
                <option key={eng.raw} value={eng.raw}>
                  {eng.raw}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Month Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              <option value="all">All months</option>
              {monthList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>
        </div>

        <div className={styles.countText}>{filteredVisits.length} visits</div>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th} style={{ width: "12%" }}>
                DATE
              </th>
              <th className={styles.th} style={{ width: "22%" }}>
                CENTER
              </th>
              <th className={styles.th} style={{ width: "16%" }}>
                DEVICE
              </th>
              <th className={styles.th} style={{ width: "14%" }}>
                VISIT TYPE
              </th>
              <th className={styles.th} style={{ width: "14%" }}>
                ENGINEER
              </th>
              <th className={styles.th} style={{ width: "14%" }}>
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
            {filteredVisits.map((visit) => (
              <tr key={visit.id} className={styles.tr}>
                {/* Date */}
                <td className={styles.td}>
                  <span className={styles.dateBold}>{visit.date}</span>
                </td>

                {/* Center */}
                <td className={styles.td}>
                  <div className={styles.centerNameCell}>{visit.center}</div>
                </td>

                {/* Device */}
                <td className={styles.td}>
                  <span className={styles.deviceCell}>{visit.device}</span>
                </td>

                {/* Visit Type */}
                <td className={styles.td}>
                  <span
                    className={`${styles.typeBadge} ${getVisitTypeClass(
                      visit.visitType
                    )}`}
                  >
                    {visit.visitType === "Delivery" && (
                      <FontAwesomeIcon
                        icon={faTruckFast}
                        style={{ marginRight: 5, fontSize: "11px" }}
                      />
                    )}
                    {visit.visitTypeLabel || visit.visitType}
                  </span>
                </td>

                {/* Engineer */}
                <td className={styles.td}>
                  <div className={styles.engineerCell}>
                  
                    <span className={styles.engineerName}>
                      {visit.engineer.name}
                    </span>
                  </div>
                </td>

                {/* Notes */}
                <td className={styles.td}>
                  <div className={styles.notesCell}>{visit.notes}</div>
                </td>

                {/* Actions */}
                <td className={styles.td}>
                  {canEditVisits && (
                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        title="Edit Visit"
                        onClick={() => handleOpenEditModal(visit)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.deleteBtn}`}
                        title="Delete Visit"
                        onClick={() => handleDeleteVisit(visit.id)}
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

      {/* ================= LOG VISIT MODAL (Matching Image 2) ================= */}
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
                  {editingVisitId ? "Edit Visit" : "Log Visit"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Record a first visit, follow-up, device check, collection or
                  demo.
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

            {/* Form */}
            <form onSubmit={handleSaveVisit}>
              <div className={styles.formGrid}>
                {/* Center * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Center <span className={styles.requiredStar}>*</span>
                  </label>
                  <datalist id="visits-centers-datalist">
                    {centerOptions.map((c) => (
                      <option key={c.id || c.label} value={c.label} />
                    ))}
                  </datalist>
                  <input
                    type="text"
                    required
                    list="visits-centers-datalist"
                    placeholder="Select or type center name"
                    className={styles.input}
                    value={formCenter}
                    onChange={(e) => setFormCenter(e.target.value)}
                  />
                </div>

                {/* Device */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Device</label>
                  <select
                    className={styles.input}
                    value={formDevice}
                    onChange={(e) => setFormDevice(e.target.value)}
                  >
                    <option value="">None</option>
                    {deviceList.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Engineer (auto-assigned from session / owner) */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Engineer</label>
                  <input
                    type="text"
                    readOnly
                    className={styles.input}
                    style={{ backgroundColor: "#f8fafc", color: "#475569", cursor: "default" }}
                    value={formEngineerName || user?.name || ""}
                  />
                </div>

                {/* Date * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className={styles.input}
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Visit type */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>Visit type</label>
                <select
                  className={styles.input}
                  value={formType}
                  onChange={(e) =>
                    setFormType(e.target.value as VisitItem["visitType"])
                  }
                >
                  {visitTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Findings & notes */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>Findings & notes</label>
                <div className={styles.notesWrapper}>
                  <textarea
                    placeholder="Error codes, parts needed, outcome..."
                    className={styles.textarea}
                    value={formNotes}
                    onChange={(e) => {
                      setFormNotes(e.target.value);
                      setNotesSource("typed");
                    }}
                  />
                  <VoiceRecorderButton
                    context="visits.notes"
                    className={styles.micIcon}
                    onTranscript={(t) => {
                      setFormNotes((prev) => (prev ? `${prev}\n${t}` : t));
                      setNotesSource("voice");
                    }}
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
                  <span>Save visit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
