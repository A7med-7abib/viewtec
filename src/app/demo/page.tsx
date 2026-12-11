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
  faClock,
 
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./demo.module.css";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";
import {
  ApiRequestError,
  centersService,
  demosService,
  doctorsService,
  emitToast,
  extractLookupNames,
  mapDemoFromApi,
  mapDemoStatusToApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";

interface DemoItem {
  id: string;
  startDate: string;
  rawStartDate?: string;
  startTime: string;
  endDate: string;
  rawEndDate?: string;
  center: string;
  doctor: string;
  product: string;
  engineer: string;
  salesman: string;
  status: "Scheduled" | "Completed" | "Postponed" | "Cancelled";
  notes: string;
}

const statusOptions: DemoItem["status"][] = [
  "Scheduled",
  "Completed",
  "Postponed",
  "Cancelled",
];

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function DemoPage() {
  const { lookups, user, refreshLookups } = useAuth();
  const canEditDemos = canEditModule(user, "demos");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [demos, setDemos] = useState<DemoItem[]>([]);
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const [doctorRecords, setDoctorRecords] = useState<Array<Record<string, unknown>>>([]);
  const [listBusyProductIds, setListBusyProductIds] = useState<number[]>([]);
  const [editingDemoProductId, setEditingDemoProductId] = useState<number | null>(null);
  const [demoProductError, setDemoProductError] = useState<string | null>(null);

  const centerOptions = useMemo(
    () => extractLookupNames(centerRecords),
    [centerRecords]
  );
  const doctorOptions = useMemo(
    () => ["— None —", ...extractLookupNames(doctorRecords)],
    [doctorRecords]
  );
  const engineerOptions = useMemo(
    () => extractLookupNames(lookups?.engineers),
    [lookups?.engineers]
  );
  const productRecords = useMemo(
    () => (lookups?.products ?? []) as Array<Record<string, unknown>>,
    [lookups?.products]
  );
  const busyProductIdSet = useMemo(() => {
    const ids = new Set<number>(listBusyProductIds);
    const globalBusy = (lookups as Record<string, unknown> | null)?.busy_demo_product_ids;
    if (Array.isArray(globalBusy)) {
      globalBusy.forEach((id) => {
        const n = Number(id);
        if (!isNaN(n) && n > 0) ids.add(n);
      });
    }
    productRecords.forEach((p) => {
      if (p.has_active_demo === true && p.id != null) {
        ids.add(Number(p.id));
      }
    });
    return ids;
  }, [listBusyProductIds, lookups, productRecords]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedEngineer, setSelectedEngineer] = useState("all");

  useEffect(() => {
    let active = true;
    Promise.all([
      demosService.list({ per_page: 50 }),
      centersService.list({ per_page: 100 }).catch(() => ({ data: [] })),
      doctorsService.list({ per_page: 100 }).catch(() => ({ data: [] })),
    ])
      .then(([res, centersRes, doctorsRes]) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setDemos(rows.map((d) => mapDemoFromApi(d as Record<string, unknown>)));
        const resObj = res as unknown as Record<string, unknown>;
        const metaObj = (res.meta ?? {}) as Record<string, unknown>;
        const busyRaw = resObj.busy_product_ids ?? metaObj.busy_product_ids;
        if (Array.isArray(busyRaw)) {
          setListBusyProductIds(
            busyRaw.map((id) => Number(id)).filter((n) => !isNaN(n) && n > 0)
          );
        }
        if (Array.isArray(centersRes.data)) {
          setCenterRecords(centersRes.data as Array<Record<string, unknown>>);
        }
        if (Array.isArray(doctorsRes.data)) {
          setDoctorRecords(doctorsRes.data as Array<Record<string, unknown>>);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load demos."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return resumePendingForTargetType(
      "demo",
      (targetId) => {
        setDemos((prev) =>
          prev.map((d) =>
            d.id === targetId && !d.notes
              ? { ...d, notes: "Transcribing voice note..." }
              : d
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await demosService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setDemos((prev) =>
            prev.map((d) => (d.id === targetId ? { ...d, notes: freshText } : d))
          );
        } catch {
          setDemos((prev) =>
            prev.map((d) => (d.id === targetId ? { ...d, notes: transcript } : d))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDemoId, setEditingDemoId] = useState<string | null>(null);

  // Form Fields
  const [formCenter, setFormCenter] = useState("");
  const [formDoctor, setFormDoctor] = useState("— None —");
  const [formEngineer, setFormEngineer] = useState("");
  const [formProduct, setFormProduct] = useState("");
  const [formStartDate, setFormStartDate] = useState(() => getTodayIso());
  const [formEndDate, setFormEndDate] = useState(() => getTodayIso());
  const [formTime, setFormTime] = useState("10:30");
  const [formStatus, setFormStatus] = useState<DemoItem["status"]>("Scheduled");
  const [formNotes, setFormNotes] = useState("");

  const handleOpenAddModal = () => {
    const todayIso = getTodayIso();
    setEditingDemoId(null);
    setEditingDemoProductId(null);
    setDemoProductError(null);
    setFormCenter(centerOptions[0] ?? "");
    setFormDoctor(doctorOptions[0] ?? "— None —");
    setFormEngineer(user?.name || engineerOptions[0] || "");
    const firstAvailable = productRecords.find((p) => {
      const pid = Number(p.id ?? 0);
      return pid > 0 && !busyProductIdSet.has(pid);
    });
    setFormProduct(firstAvailable ? String(firstAvailable.name ?? "") : "");
    setFormStartDate(todayIso);
    setFormEndDate(todayIso);
    setFormTime("10:30");
    setFormStatus("Scheduled");
    setFormNotes("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (demo: DemoItem) => {
    const todayIso = getTodayIso();
    setEditingDemoId(demo.id);
    const matchedProdId = resolveLookupId(productRecords, demo.product, 0);
    setEditingDemoProductId(matchedProdId > 0 ? matchedProdId : null);
    setDemoProductError(null);
    setFormCenter(demo.center);
    setFormDoctor(demo.doctor || "— None —");
    setFormEngineer(demo.engineer);
    setFormProduct(demo.product);
    setFormStartDate(demo.rawStartDate || todayIso);
    setFormEndDate(demo.rawEndDate || demo.rawStartDate || todayIso);
    setFormTime(demo.startTime || "10:30");
    setFormStatus(demo.status);
    setFormNotes(demo.notes);
    setIsModalOpen(true);
  };

  const handleDeleteDemo = async (id: string) => {
    if (confirm("Are you sure you want to remove this demo?")) {
      try {
        await demosService.remove(id);
        setDemos(demos.filter((d) => d.id !== id));
        void refreshLookups();
        emitToast("success", "Demo removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete demo."
        );
      }
    }
  };

  const handleSaveDemo = async (e: React.FormEvent) => {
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

    const centerId = resolveLookupId(
      centerRecords,
      formCenter.split(" — ")[0].trim(),
      1
    );
    const doctorId =
      formDoctor && formDoctor !== "— None —"
        ? resolveLookupId(doctorRecords, formDoctor, 0)
        : 0;
    const productId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      formProduct,
      1
    );

    const existingNotes = formNotes.trim();
    let savedId = editingDemoId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "demos.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const mergedNotes = existingNotes ? `${existingNotes}\n${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: mergedNotes,
            transcriptionId: tid,
            fetchRecord: (id) => demosService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              demosService.update(id, {
                ...payload,
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setDemos((prev) =>
                prev.map((d) => (d.id === id ? { ...d, notes: finalText } : d))
              );
            },
          });
        },
        { targetType: "demo", targetField: "notes" }
      );

    const payload = {
      center_id: centerId,
      doctor_id: doctorId > 0 ? doctorId : null,
      product_id: productId,
      start_date: formStartDate,
      start_time: formTime || null,
      end_date: formEndDate || null,
      status: mapDemoStatusToApi(formStatus),
      notes: existingNotes || null,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    try {
      if (editingDemoId) {
        const res = await demosService.update(editingDemoId, payload);
        resolveTargetId(editingDemoId);
        const mapped = res.data
          ? mapDemoFromApi(res.data as Record<string, unknown>)
          : null;
        setDemos((prev) =>
          prev.map((d) =>
            d.id === editingDemoId
              ? mapped ?? {
                  ...d,
                  center: formCenter,
                  doctor: formDoctor === "— None —" ? "" : formDoctor,
                  engineer: formEngineer,
                  product: formProduct,
                  startDate: formatDateStr(formStartDate),
                  rawStartDate: formStartDate,
                  startTime: formTime,
                  endDate: formatDateStr(formEndDate),
                  rawEndDate: formEndDate,
                  status: formStatus,
                  notes: initialDisplayNotes,
                }
              : d
          )
        );
        emitToast("success", "Demo updated.");
      } else {
        const res = await demosService.create(payload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newDemo: DemoItem = res.data
          ? mapDemoFromApi(res.data as Record<string, unknown>)
          : {
              id: savedId,
              center: formCenter,
              doctor: formDoctor === "— None —" ? "" : formDoctor,
              engineer: formEngineer,
              salesman: formEngineer,
              product: formProduct,
              startDate: formatDateStr(formStartDate),
              rawStartDate: formStartDate,
              startTime: formTime,
              endDate: formatDateStr(formEndDate),
              rawEndDate: formEndDate,
              status: formStatus,
              notes: initialDisplayNotes,
            };
        setDemos([newDemo, ...demos]);
        emitToast("success", "Demo scheduled.");
      }
      setIsModalOpen(false);
      void refreshLookups();
    } catch (err) {
      savedId = "";
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors?.product_id?.[0]) {
        setDemoProductError(err.errors.product_id[0]);
      }
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save demo."
      );
    }
  };

  // Filtered Demos
  const filteredDemos = useMemo(() => {
    return demos.filter((demo) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        demo.center.toLowerCase().includes(search) ||
        demo.doctor.toLowerCase().includes(search) ||
        demo.product.toLowerCase().includes(search) ||
        demo.salesman.toLowerCase().includes(search) ||
        demo.notes.toLowerCase().includes(search);

      const matchStatus =
        selectedStatus === "all" || demo.status === selectedStatus;

      const matchEngineer =
        selectedEngineer === "all" || demo.engineer === selectedEngineer;

      return matchSearch && matchStatus && matchEngineer;
    });
  }, [demos, searchTerm, selectedStatus, selectedEngineer]);

  const getStatusClass = (status: DemoItem["status"]) => {
    switch (status) {
      case "Scheduled":
        return styles.statusScheduled;
      case "Completed":
        return styles.statusCompleted;
      case "Postponed":
        return styles.statusPostponed;
      case "Cancelled":
        return styles.statusCancelled;
      default:
        return styles.statusScheduled;
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Demos</h1>
          
        </div>

        <div className={styles.headerActions}>
          {canEditDemos && (
            <button
              type="button"
              className={styles.recordBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Record Demo</span>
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
              placeholder="Search center, doctor or product..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Status Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
            >
              <option value="all">All statuses</option>
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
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
              {engineerOptions.map((eng) => (
                <option key={eng} value={eng}>
                  {eng}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>
        </div>

        <div className={styles.countText}>{filteredDemos.length} demos</div>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th} style={{ width: "11%" }}>
                START DATE
              </th>
              <th className={styles.th} style={{ width: "10%" }}>
                END DATE
              </th>
              <th className={styles.th} style={{ width: "18%" }}>
                CENTER
              </th>
              <th className={styles.th} style={{ width: "14%" }}>
                DOCTOR
              </th>
              <th className={styles.th} style={{ width: "13%" }}>
                PRODUCT
              </th>
              <th className={styles.th} style={{ width: "10%" }}>
                SALESMAN
              </th>
              <th className={styles.th} style={{ width: "10%" }}>
                STATUS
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
            {filteredDemos.map((demo) => (
              <tr key={demo.id} className={styles.tr}>
                {/* Start Date & Time */}
                <td className={styles.td}>
                  <div className={styles.dateCell}>
                    <span className={styles.dateBold}>{demo.startDate}</span>
                    <span className={styles.timeMuted}>
                      <FontAwesomeIcon
                        icon={faClock}
                        className={styles.clockIcon}
                      />
                      <span>{demo.startTime}</span>
                    </span>
                  </div>
                </td>

                {/* End Date */}
                <td className={styles.td}>
                  <span className={styles.dateBold}>{demo.endDate}</span>
                </td>

                {/* Center */}
                <td className={styles.td}>
                  <div className={styles.centerNameCell}>{demo.center}</div>
                </td>

                {/* Doctor */}
                <td className={styles.td}>
                  <span className={styles.doctorNameCell}>
                    {demo.doctor || "—"}
                  </span>
                </td>

                {/* Product */}
                <td className={styles.td}>
                  <span className={styles.productNameCell}>{demo.product}</span>
                </td>

                {/* Salesman */}
                <td className={styles.td}>
                  <span className={styles.salesmanCell}>{demo.salesman}</span>
                </td>

                {/* Status */}
                <td className={styles.td}>
                  <span
                    className={`${styles.statusBadge} ${getStatusClass(
                      demo.status
                    )}`}
                  >
                    <span className={styles.statusDot} />
                    <span>{demo.status}</span>
                  </span>
                </td>

                {/* Notes */}
                <td className={styles.td}>
                  <div className={styles.notesCell}>{demo.notes}</div>
                </td>

                {/* Actions */}
                <td className={styles.td}>
                  {canEditDemos && (
                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        title="Edit Demo"
                        onClick={() => handleOpenEditModal(demo)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.deleteBtn}`}
                        title="Delete Demo"
                        onClick={() => handleDeleteDemo(demo.id)}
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

      {/* ================= RECORD DEMO MODAL (Matching Image 2) ================= */}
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
                  {editingDemoId ? "Edit Demo" : "Record Demo"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Schedule or log a device demonstration — multi-day demos use
                  start and end dates.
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
            <form onSubmit={handleSaveDemo}>
              <div className={styles.formGrid}>
                {/* Center * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Center <span className={styles.requiredStar}>*</span>
                  </label>
                  <select
                    className={styles.input}
                    value={formCenter}
                    onChange={(e) => setFormCenter(e.target.value)}
                  >
                    {centerOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Doctor */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Doctor</label>
                  <select
                    className={styles.input}
                    value={formDoctor}
                    onChange={(e) => setFormDoctor(e.target.value)}
                  >
                    {doctorOptions.map((d) => (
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
                    value={formEngineer || user?.name || ""}
                  />
                </div>

              
                

                {/* Product * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Product <span className={styles.requiredStar}>*</span>
                  </label>
                  <select
                    required
                    className={styles.input}
                    value={formProduct}
                    onChange={(e) => {
                      setFormProduct(e.target.value);
                      setDemoProductError(null);
                    }}
                  >
                    <option value="">Select product...</option>
                    {productRecords.map((prod) => {
                      const pid = Number(prod.id ?? 0);
                      const pName = String(prod.name ?? "");
                      const isBusy =
                        pid > 0 &&
                        busyProductIdSet.has(pid) &&
                        pid !== editingDemoProductId;
                      return (
                        <option key={pid || pName} value={pName} disabled={isBusy}>
                          {isBusy
                            ? `${pName} — Currently scheduled in active demo`
                            : pName}
                        </option>
                      );
                    })}
                  </select>
                  {demoProductError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {demoProductError}
                    </span>
                  )}
                </div>

                {/* Start Date * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className={styles.input}
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                  />
                </div>

                {/* End Date */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>End date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                  />
                </div>

                {/* Time */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Status */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>Status</label>
                <select
                  className={styles.input}
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(e.target.value as DemoItem["status"])
                  }
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Notes */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>Notes</label>
                <div className={styles.notesWrapper}>
                  <textarea
                    placeholder="Preparation, attendees, expected outcome..."
                    className={styles.textarea}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="demos.notes"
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
                  <span>Save demo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
