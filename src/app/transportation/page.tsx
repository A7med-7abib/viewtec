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
  faLocationDot,
  faChevronRight,
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./transportation.module.css";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";
import {
  ApiRequestError,
  emitToast,
  formatMonthYear,
  mapTripFromApi,
  syncVoiceTranscriptToSavedRecord,
  tripsService,
} from "@/lib/api";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";

interface RouteStop {
  location: string;
  costFromPrev: number;
}

interface TripItem {
  id: string;
  date: string;
  rawDate?: string;
  monthYear: string;
  stops: RouteStop[];
  otherExpenses: number;
  totalCost: number;
  notes: string;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TransportationPage() {
  const { user } = useAuth();
  const canEditTrips = canEditModule(user, "trips");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [trips, setTrips] = useState<TripItem[]>([]);
  const monthOptions = useMemo(
    () => Array.from(new Set(trips.map((t) => t.monthYear).filter(Boolean))),
    [trips]
  );
  const { exporting, startExport } = useAsyncExport();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("all");

  useEffect(() => {
    let active = true;
    tripsService
      .list({ per_page: 25 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setTrips(rows.map((t) => mapTripFromApi(t as Record<string, unknown>)));
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load trips."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return resumePendingForTargetType(
      "trip",
      (targetId) => {
        setTrips((prev) =>
          prev.map((t) =>
            t.id === targetId && (!t.notes || t.notes === "—")
              ? { ...t, notes: "Transcribing voice note..." }
              : t
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await tripsService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setTrips((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, notes: freshText } : t))
          );
        } catch {
          setTrips((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, notes: transcript } : t))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTripId, setEditingTripId] = useState<string | null>(null);

  // Form Fields
  const [formDate, setFormDate] = useState(() => getTodayIso());
  const [formStops, setFormStops] = useState<RouteStop[]>([
    { location: "", costFromPrev: 0 },
    { location: "", costFromPrev: 0 },
  ]);
  const [formOtherExpenses, setFormOtherExpenses] = useState<number | "">("");
  const [formNotes, setFormNotes] = useState("");

  // Live Cost Calculations for Modal
  const calculatedLegsCost = useMemo(() => {
    return formStops.reduce((sum, s, idx) => {
      if (idx === 0) return 0;
      return sum + (Number(s.costFromPrev) || 0);
    }, 0);
  }, [formStops]);

  const calculatedTotalCost = useMemo(() => {
    const others = typeof formOtherExpenses === "number" ? formOtherExpenses : 0;
    return calculatedLegsCost + others;
  }, [calculatedLegsCost, formOtherExpenses]);

  const numberOfLegs = formStops.length > 1 ? formStops.length - 1 : 1;

  // Open Modal to Add
  const handleOpenAddModal = () => {
    setEditingTripId(null);
    setFormDate(getTodayIso());
    setFormStops([
      { location: "", costFromPrev: 0 },
      { location: "", costFromPrev: 0 },
    ]);
    setFormOtherExpenses("");
    setFormNotes("");
    setIsModalOpen(true);
  };

  // Open Modal to Edit
  const handleOpenEditModal = (trip: TripItem) => {
    setEditingTripId(trip.id);
    setFormDate(trip.rawDate || getTodayIso());
    setFormStops(trip.stops.map((s) => ({ ...s })));
    setFormOtherExpenses(trip.otherExpenses || "");
    setFormNotes(trip.notes === "—" ? "" : trip.notes);
    setIsModalOpen(true);
  };

  const handleAddStop = () => {
    setFormStops([...formStops, { location: "", costFromPrev: 0 }]);
  };

  const handleRemoveStop = (index: number) => {
    if (formStops.length > 2) {
      setFormStops(formStops.filter((_, i) => i !== index));
    }
  };

  const handleStopLocationChange = (index: number, val: string) => {
    const updated = [...formStops];
    updated[index].location = val;
    setFormStops(updated);
  };

  const handleStopCostChange = (index: number, val: string) => {
    const updated = [...formStops];
    updated[index].costFromPrev = val === "" ? 0 : Number(val);
    setFormStops(updated);
  };

  const handleDeleteTrip = async (id: string) => {
    if (confirm("Are you sure you want to remove this trip?")) {
      try {
        await tripsService.remove(id);
        setTrips(trips.filter((t) => t.id !== id));
        emitToast("success", "Trip removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete trip."
        );
      }
    }
  };

  const handleSaveTrip = async (e: React.FormEvent) => {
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

    const cleanStops = formStops.map((s, idx) => ({
      location: s.location.trim() || (idx === 0 ? "Origin" : "Destination"),
      costFromPrev: idx === 0 ? 0 : Number(s.costFromPrev) || 0,
    }));

    const othersNum =
      typeof formOtherExpenses === "number" ? formOtherExpenses : 0;

    const existingNotes = formNotes.trim();
    let savedId = editingTripId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "trips.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const merged = existingNotes ? `${existingNotes} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => tripsService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              tripsService.update(id, {
                ...payload,
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setTrips((prev) =>
                prev.map((t) => (t.id === id ? { ...t, notes: finalText } : t))
              );
            },
          });
        },
        { targetType: "trip", targetField: "notes" }
      );

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "—");

    const payload = {
      trip_date: formDate,
      other_expenses: othersNum,
      notes: existingNotes || null,
      legs: cleanStops.map((s) => ({
        location: s.location,
        cost_from_prev: s.costFromPrev,
      })),
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    try {
      if (editingTripId) {
        const res = await tripsService.update(editingTripId, payload);
        resolveTargetId(editingTripId);
        const mapped = res.data
          ? mapTripFromApi(res.data as Record<string, unknown>)
          : null;
        setTrips((prev) =>
          prev.map((t) =>
            t.id === editingTripId
              ? mapped ?? {
                  ...t,
                  date: formatDateStr(formDate),
                  rawDate: formDate,
                  monthYear: formatMonthYear(formDate),
                  stops: cleanStops,
                  otherExpenses: othersNum,
                  totalCost: calculatedTotalCost,
                  notes: initialDisplayNotes,
                }
              : t
          )
        );
        emitToast("success", "Trip updated.");
      } else {
        const res = await tripsService.create(payload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newTrip: TripItem = res.data
          ? mapTripFromApi(res.data as Record<string, unknown>)
          : {
              id: savedId,
              date: formatDateStr(formDate),
              rawDate: formDate,
              monthYear: formatMonthYear(formDate),
              stops: cleanStops,
              otherExpenses: othersNum,
              totalCost: calculatedTotalCost,
              notes: initialDisplayNotes,
            };
        setTrips([newTrip, ...trips]);
        emitToast("success", "Trip created.");
      }
      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save trip."
      );
    }
  };

  // Filtered Trips
  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        t.stops.some((s) => s.location.toLowerCase().includes(search)) ||
        t.notes.toLowerCase().includes(search);

      const matchMonth =
        selectedMonth === "all" || t.monthYear === selectedMonth;

      return matchSearch && matchMonth;
    });
  }, [trips, searchTerm, selectedMonth]);

  const handleExportMonthly = () => {
    if (!exporting) {
      void startExport(
        () => tripsService.export({ format: "xlsx" }),
        () =>
          downloadCsvFile(
            `ViewTec_Trips_Export_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Date", "Month", "Route", "Stops Cost (EGP)", "Other Expenses (EGP)", "Total Cost (EGP)", "Notes"],
            filteredTrips.map((tr) => [
              tr.date,
              tr.monthYear,
              tr.stops.map((s) => s.location).join(" -> "),
              tr.stops.reduce((sum, s) => sum + s.costFromPrev, 0),
              tr.otherExpenses,
              tr.totalCost,
              tr.notes,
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
          <h1 className={styles.pageTitle}>Transportation</h1>
         
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.exportBtn}
            onClick={handleExportMonthly}
            disabled={exporting}
          >
            <FontAwesomeIcon icon={faFileExport} />
            <span>{exporting ? "Exporting..." : "Export monthly"}</span>
          </button>
          {canEditTrips && (
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Add Trip</span>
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
              placeholder="Search from / to location..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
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
              {monthOptions.map((m) => (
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

        <div className={styles.countText}>{filteredTrips.length} trips</div>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th} style={{ width: "14%" }}>
                DATE
              </th>
              <th className={styles.th} style={{ width: "42%" }}>
                ROUTE
              </th>
              <th className={styles.th} style={{ width: "12%" }}>
                COST
              </th>
              <th className={styles.th} style={{ width: "24%" }}>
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
            {filteredTrips.map((trip) => (
              <tr key={trip.id} className={styles.tr}>
                {/* Date */}
                <td className={styles.td}>
                  <span className={styles.dateBold}>{trip.date}</span>
                </td>

                {/* Route */}
                <td className={styles.td}>
                  <div className={styles.routeContainer}>
                    {trip.stops.map((stop, sIdx) => (
                      <React.Fragment key={sIdx}>
                        {sIdx === 0 ? (
                          <span className={styles.startStopBadge}>
                            <span className={styles.startDot} />
                            <span>{stop.location}</span>
                          </span>
                        ) : (
                          <>
                            <span className={styles.routeArrow}>
                              <FontAwesomeIcon icon={faChevronRight} />
                            </span>
                            <span className={styles.nextStopBadge}>
                              <FontAwesomeIcon
                                icon={faLocationDot}
                                className={styles.stopPinIcon}
                              />
                              <span>{stop.location}</span>
                            </span>
                          </>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </td>

                {/* Cost */}
                <td className={styles.td}>
                  <span className={styles.costBold}>EGP {trip.totalCost}</span>
                </td>

                {/* Notes */}
                <td className={styles.td}>
                  <div className={styles.notesCell}>{trip.notes}</div>
                </td>

                {/* Actions */}
                <td className={styles.td}>
                  {canEditTrips && (
                    <div className={styles.actionsCell}>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        title="Edit Trip"
                        onClick={() => handleOpenEditModal(trip)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.actionBtn} ${styles.deleteBtn}`}
                        title="Delete Trip"
                        onClick={() => handleDeleteTrip(trip.id)}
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

      {/* ================= ADD / EDIT TRIP MODAL (Matching Image 2) ================= */}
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
                  {editingTripId ? "Edit Trip" : "Add Trip"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Log a trip with one or more legs — each leg between two
                  locations has its own cost.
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
            <form onSubmit={handleSaveTrip}>
              {/* Date */}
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

              {/* ROUTE STOPS & LEG COSTS */}
              <div className={styles.routeStopsSection}>
                <div className={styles.sectionHeaderRow}>
                  <span className={styles.sectionHeading}>
                    ROUTE STOPS & LEG COSTS
                  </span>
                  <button
                    type="button"
                    className={styles.addStopBtn}
                    onClick={handleAddStop}
                  >
                    + Add another stop
                  </button>
                </div>

                <div className={styles.stopsColumnsHeader}>
                  <span />
                  <span>LOCATION</span>
                  <span>COST FROM PREV · EGP</span>
                </div>

                <div className={styles.stopsList}>
                  {formStops.map((stop, idx) => (
                    <div key={idx} className={styles.stopRow}>
                      {/* Step Number */}
                      <div className={styles.stopNumberBadge}>{idx + 1}</div>

                      {/* Location Input */}
                      <input
                        type="text"
                        required={idx < 2}
                        placeholder={idx === 0 ? "Nasr City" : "Location"}
                        className={styles.input}
                        value={stop.location}
                        onChange={(e) =>
                          handleStopLocationChange(idx, e.target.value)
                        }
                      />

                      {/* Cost Input or Disabled Starting Point */}
                      <div className={styles.costInputWrapper}>
                        {idx === 0 ? (
                          <div className={styles.startCostDisabled}>
                            Trip start — no cost
                          </div>
                        ) : (
                          <>
                            <input
                              type="number"
                              min="0"
                              placeholder="0"
                              className={styles.input}
                              style={{ width: "100%" }}
                              value={stop.costFromPrev || ""}
                              onChange={(e) =>
                                handleStopCostChange(idx, e.target.value)
                              }
                            />
                            {formStops.length > 2 && (
                              <button
                                type="button"
                                className={styles.removeStopBtn}
                                onClick={() => handleRemoveStop(idx)}
                                title="Remove stop"
                              >
                                <FontAwesomeIcon icon={faXmark} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* OTHER EXPENSES */}
              <div className={styles.otherExpensesSection} style={{ marginTop: "18px" }}>
                <div className={styles.sectionHeaderRow}>
                  <span className={styles.sectionHeading}>OTHER EXPENSES</span>
                  <span className={styles.combinedBadge}>
                    One combined amount
                  </span>
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Others · EGP</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    className={styles.input}
                    value={formOtherExpenses}
                    onChange={(e) =>
                      setFormOtherExpenses(
                        e.target.value === "" ? "" : Number(e.target.value)
                      )
                    }
                  />
                </div>
              </div>

              {/* Summary Banner */}
              <div className={styles.summaryBanner} style={{ marginTop: "18px" }}>
                <div className={styles.summaryLeft}>
                  <span className={styles.summaryTitle}>
                    Trip total — {numberOfLegs} leg{numberOfLegs > 1 ? "s" : ""}{" "}
                    + other expenses
                  </span>
                  <span className={styles.summaryBreakdown}>
                    Legs EGP {calculatedLegsCost} · others EGP{" "}
                    {typeof formOtherExpenses === "number"
                      ? formOtherExpenses
                      : 0}
                  </span>
                </div>
                <div className={styles.summaryTotal}>
                  EGP {calculatedTotalCost}
                </div>
              </div>

              {/* Notes */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>Notes</label>
                <div className={styles.notesWrapper}>
                  <textarea
                    placeholder="Optional"
                    className={styles.textarea}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="trips.notes"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setFormNotes((prev) => (prev ? `${prev} ${t}` : t))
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
                  <span>Save trip</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
