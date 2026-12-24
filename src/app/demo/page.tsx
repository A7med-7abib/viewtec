"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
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
  extractEnumOptions,
  extractLookupNames,
  getCenterDisplayLabel,
  mapDemoFromApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { getProductDemoAvailability } from "@/lib/demoAvailability";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";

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
  status: "Scheduled" | "Completed" | "Busy" | "Cancelled";
  notes: string;
}

const statusOptions: DemoItem["status"][] = [
  "Scheduled",
  "Completed",
  "Busy",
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
  const [realtimeTick, setRealtimeTick] = useState(0);
  useRealtimeRefresh(["demos", "centers", "doctors", "products"], () =>
    setRealtimeTick((t) => t + 1)
  );
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const [doctorRecords, setDoctorRecords] = useState<Array<Record<string, unknown>>>([]);
  const [activeDemoProducts, setActiveDemoProducts] = useState<Record<string, unknown> | null>(null);
  const [editingDemoProductId, setEditingDemoProductId] = useState<number | null>(null);
  const [editingDemoStatusLabel, setEditingDemoStatusLabel] = useState("Scheduled");
  const [demoProductError, setDemoProductError] = useState<string | null>(null);
  const [demoStartDateError, setDemoStartDateError] = useState<string | null>(null);
  const [demoEndDateError, setDemoEndDateError] = useState<string | null>(null);
  const [demoStatusError, setDemoStatusError] = useState<string | null>(null);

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
  const userDemoStatuses = useMemo(() => {
    const enums = (lookups?.enums ?? {}) as Record<string, unknown>;
    const opts = extractEnumOptions(enums.demo_user_statuses);
    if (opts.length > 0) return opts;
    return [
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
    ];
  }, [lookups?.enums]);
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
        const activeMap = (resObj.active_demo_products ?? metaObj.active_demo_products) as
          | Record<string, unknown>
          | undefined;
        if (activeMap && typeof activeMap === "object") {
          setActiveDemoProducts(activeMap);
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
  }, [realtimeTick]);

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
  const [formUserStatus, setFormUserStatus] = useState<string>("");
  const [formNotes, setFormNotes] = useState("");
  const handledQueryCreateRef = useRef(false);

  useEffect(() => {
    if (handledQueryCreateRef.current || centerRecords.length === 0 || typeof window === "undefined") {
      return;
    }
    const sp = new URLSearchParams(window.location.search);
    const action = sp.get("action");
    const centerIdParam = sp.get("center_id");
    if (action === "create" && centerIdParam) {
      handledQueryCreateRef.current = true;
      const matchedCenter = centerRecords.find((c) => String(c.id ?? "") === centerIdParam);
      const todayIso = getTodayIso();
      queueMicrotask(() => {
        setEditingDemoId(null);
        setEditingDemoProductId(null);
        setEditingDemoStatusLabel("Scheduled");
        setDemoProductError(null);
        setDemoStartDateError(null);
        setDemoEndDateError(null);
        setDemoStatusError(null);
        setFormCenter(matchedCenter ? getCenterDisplayLabel(matchedCenter) : "");
        setFormDoctor("— None —");
        setFormProduct("");
        setFormStartDate(todayIso);
        setFormEndDate(todayIso);
        setFormTime("10:00");
        setFormNotes("");
        setIsModalOpen(true);
      });
    }
  }, [centerRecords]);

  const selectedProductId = useMemo(
    () => resolveLookupId(productRecords, formProduct, 0),
    [productRecords, formProduct]
  );
  const selectedProductAvail = useMemo(
    () =>
      getProductDemoAvailability(
        selectedProductId,
        lookups as Record<string, unknown> | null,
        activeDemoProducts
      ),
    [selectedProductId, lookups, activeDemoProducts]
  );

  const isClosingDemo =
    Boolean(editingDemoId) &&
    (formUserStatus === "completed" || formUserStatus === "cancelled");

  const handleSelectProduct = (productName: string) => {
    setFormProduct(productName);
    setDemoProductError(null);
    setDemoStartDateError(null);
    const pid = resolveLookupId(productRecords, productName, 0);
    const avail = getProductDemoAvailability(
      pid,
      lookups as Record<string, unknown> | null,
      activeDemoProducts
    );
    if (!editingDemoId && avail.hasActiveDemo && avail.nextAvailableDate) {
      if (formStartDate < avail.nextAvailableDate) {
        setFormStartDate(avail.nextAvailableDate);
        if (formEndDate < avail.nextAvailableDate) {
          setFormEndDate(avail.nextAvailableDate);
        }
      }
    }
  };

  const handleOpenAddModal = () => {
    const todayIso = getTodayIso();
    setEditingDemoId(null);
    setEditingDemoProductId(null);
    setEditingDemoStatusLabel("Scheduled");
    setDemoProductError(null);
    setDemoStartDateError(null);
    setDemoEndDateError(null);
    setDemoStatusError(null);
    setFormCenter("");
    setFormDoctor(doctorOptions[0] ?? "— None —");
    setFormEngineer(user?.name || engineerOptions[0] || "");
    const firstProdName = productRecords[0] ? String(productRecords[0].name ?? "") : "";
    const firstProdId = productRecords[0] ? Number(productRecords[0].id ?? 0) : 0;
    const avail = getProductDemoAvailability(
      firstProdId,
      lookups as Record<string, unknown> | null,
      activeDemoProducts
    );
    const initialDate =
      avail.hasActiveDemo && avail.nextAvailableDate && avail.nextAvailableDate > todayIso
        ? avail.nextAvailableDate
        : todayIso;
    setFormProduct(firstProdName);
    setFormStartDate(initialDate);
    setFormEndDate(initialDate);
    setFormTime("10:30");
    setFormUserStatus("");
    setFormNotes("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (demo: DemoItem) => {
    const todayIso = getTodayIso();
    setEditingDemoId(demo.id);
    const matchedProdId = resolveLookupId(productRecords, demo.product, 0);
    setEditingDemoProductId(matchedProdId > 0 ? matchedProdId : null);
    setEditingDemoStatusLabel(demo.status);
    setDemoProductError(null);
    setDemoStartDateError(null);
    setDemoEndDateError(null);
    setDemoStatusError(null);
    setFormCenter(demo.center);
    setFormDoctor(demo.doctor || "— None —");
    setFormEngineer(demo.engineer);
    setFormProduct(demo.product);
    setFormStartDate(demo.rawStartDate || todayIso);
    setFormEndDate(demo.rawEndDate || demo.rawStartDate || todayIso);
    setFormTime(demo.startTime || "10:30");
    setFormUserStatus(
      demo.status === "Completed"
        ? "completed"
        : demo.status === "Cancelled"
          ? "cancelled"
          : ""
    );
    setFormNotes(demo.notes);
    setIsModalOpen(true);
  };

  const applyAvailabilityFromResponse = (res: unknown) => {
    const resObj = (res ?? {}) as Record<string, unknown>;
    const metaObj = (resObj.meta ?? {}) as Record<string, unknown>;
    const activeMap = (resObj.active_demo_products ?? metaObj.active_demo_products) as
      | Record<string, unknown>
      | undefined;
    if (activeMap && typeof activeMap === "object") {
      setActiveDemoProducts(activeMap);
    }
  };

  const handleDeleteDemo = async (id: string) => {
    if (confirm("Are you sure you want to remove this demo?")) {
      try {
        const res = await demosService.remove(id);
        setDemos((prev) => prev.filter((d) => d.id !== id));
        applyAvailabilityFromResponse(res);
        void refreshLookups();
        setRealtimeTick((t) => t + 1);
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

    const needle = formCenter.trim().toLowerCase();
    const matchedCenter = effectiveCenterRecords.find((c) => {
      const cname = String(c.name ?? "").trim().toLowerCase();
      const disp = getCenterDisplayLabel(c).trim().toLowerCase();
      const base = needle.split(" — ")[0].trim();
      return disp === needle || cname === needle || cname === base;
    });
    const centerId = matchedCenter
      ? Number(matchedCenter.id ?? 0)
      : resolveLookupId(
          effectiveCenterRecords,
          formCenter.split(" — ")[0].trim(),
          0
        );
    if (!centerId || centerId <= 0) {
      emitToast("warning", "Please select a valid center from the list.");
      return;
    }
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

    const payload: Record<string, unknown> = {
      center_id: centerId,
      doctor_id: doctorId > 0 ? doctorId : null,
      product_id: productId,
      start_date: formStartDate,
      start_time: formTime || null,
      ...(!isClosingDemo ? { end_date: formEndDate || formStartDate } : {}),
      ...(editingDemoId && formUserStatus ? { status: formUserStatus } : {}),
      notes: existingNotes || null,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    const resolvedDisplayStatus: DemoItem["status"] =
      formUserStatus === "completed"
        ? "Completed"
        : formUserStatus === "cancelled"
          ? "Cancelled"
          : selectedProductAvail.hasActiveDemo && !editingDemoId
            ? "Busy"
            : "Scheduled";

    try {
      if (editingDemoId) {
        const res = await demosService.update(editingDemoId, payload);
        resolveTargetId(editingDemoId);
        applyAvailabilityFromResponse(res);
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
                  status: resolvedDisplayStatus,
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
        applyAvailabilityFromResponse(res);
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
              status: resolvedDisplayStatus,
              notes: initialDisplayNotes,
            };
        setDemos([newDemo, ...demos]);
        emitToast("success", "Demo scheduled.");
      }
      setIsModalOpen(false);
      void refreshLookups();
      setRealtimeTick((t) => t + 1);
    } catch (err) {
      savedId = "";
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors) {
        if (err.errors.product_id?.[0]) setDemoProductError(err.errors.product_id[0]);
        if (err.errors.start_date?.[0]) setDemoStartDateError(err.errors.start_date[0]);
        if (err.errors.end_date?.[0]) setDemoEndDateError(err.errors.end_date[0]);
        if (err.errors.status?.[0]) setDemoStatusError(err.errors.status[0]);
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
      case "Busy":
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
                  <datalist id="demo-centers-datalist">
                    {centerOptions.map((c) => (
                      <option key={c.id || c.label} value={c.label} />
                    ))}
                  </datalist>
                  <input
                    type="text"
                    required
                    list="demo-centers-datalist"
                    placeholder="Select or type center name"
                    className={styles.input}
                    value={formCenter}
                    onChange={(e) => setFormCenter(e.target.value)}
                  />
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
                    onChange={(e) => handleSelectProduct(e.target.value)}
                  >
                    <option value="">Select product...</option>
                    {productRecords.map((prod) => {
                      const pid = Number(prod.id ?? 0);
                      const pName = String(prod.name ?? "");
                      const avail = getProductDemoAvailability(
                        pid,
                        lookups as Record<string, unknown> | null,
                        activeDemoProducts
                      );
                      const showBusyHint =
                        avail.hasActiveDemo && pid !== editingDemoProductId && avail.nextAvailableDate;
                      return (
                        <option key={pid || pName} value={pName}>
                          {showBusyHint
                            ? `${pName} (Next available: ${avail.nextAvailableDate})`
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
                    min={
                      !editingDemoId &&
                      selectedProductAvail.hasActiveDemo &&
                      selectedProductAvail.nextAvailableDate
                        ? selectedProductAvail.nextAvailableDate
                        : undefined
                    }
                    className={styles.input}
                    value={formStartDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setFormStartDate(nextStart);
                      setDemoStartDateError(null);
                      if (formEndDate < nextStart) {
                        setFormEndDate(nextStart);
                      }
                    }}
                  />
                  {!editingDemoId &&
                    selectedProductAvail.hasActiveDemo &&
                    selectedProductAvail.nextAvailableDate && (
                      <span style={{ fontSize: 11.5, color: "#b45309", marginTop: 4 }}>
                        Active demo ends on {selectedProductAvail.nextAvailableDate}. Scheduling on or
                        after this date will automatically be set to Busy.
                      </span>
                    )}
                  {demoStartDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {demoStartDateError}
                    </span>
                  )}
                </div>

                {/* End Date * */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    End date {!isClosingDemo && <span className={styles.requiredStar}>*</span>}
                  </label>
                  <input
                    type="date"
                    required={!isClosingDemo}
                    disabled={isClosingDemo}
                    min={formStartDate || undefined}
                    className={styles.input}
                    style={
                      isClosingDemo
                        ? { backgroundColor: "#f8fafc", color: "#64748b", cursor: "not-allowed" }
                        : undefined
                    }
                    value={formEndDate}
                    onChange={(e) => {
                      setFormEndDate(e.target.value);
                      setDemoEndDateError(null);
                    }}
                  />
                  {isClosingDemo && (
                    <span style={{ fontSize: 11.5, color: "#059669", marginTop: 4 }}>
                      End date will automatically be set to today.
                    </span>
                  )}
                  {demoEndDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {demoEndDateError}
                    </span>
                  )}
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
                {!editingDemoId ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      className={`${styles.statusBadge} ${
                        selectedProductAvail.hasActiveDemo
                          ? styles.statusPostponed
                          : styles.statusScheduled
                      }`}
                    >
                      <span className={styles.statusDot} />
                      <span>
                        {selectedProductAvail.hasActiveDemo ? "Busy" : "Scheduled"}
                      </span>
                    </span>
                    <span style={{ fontSize: 12, color: "#64748b" }}>
                      Assigned automatically based on product availability
                    </span>
                  </div>
                ) : (
                  <>
                    <select
                      className={styles.input}
                      value={formUserStatus}
                      onChange={(e) => {
                        setFormUserStatus(e.target.value);
                        setDemoStatusError(null);
                      }}
                    >
                      <option value="">
                        Keep current ({editingDemoStatusLabel})
                      </option>
                      {userDemoStatuses
                        .filter((opt) => opt.value !== "postponed" && opt.value !== "busy")
                        .map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                    </select>
                    {demoStatusError && (
                      <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                        {demoStatusError}
                      </span>
                    )}
                  </>
                )}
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
