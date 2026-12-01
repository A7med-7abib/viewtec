"use client";

import React, { useState, useMemo, useEffect } from "react";
import styles from "./events.module.css";
import {
  ApiRequestError,
  conferencesService,
  emitToast,
  mapConferenceFromApi,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useVoice } from "@/context/VoiceContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faMagnifyingGlass,
  faLocationDot,
  faUserGroup,
  faCalendarDays,
  faClock,
  faXmark,
  faCheck,
  faCalendarWeek,
  faTableCellsLarge,
} from "@fortawesome/free-solid-svg-icons";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

// --- TYPES ---
export type ConferenceStatus = "Ongoing" | "Upcoming" | "Past" | "Cancelled";

export interface DailyPlanItem {
  dayNumber: number;
  dateStr: string;
  doctorName: string;
  notes: string;
}

export interface EngineerBadge {
  initials: string;
  bg: string;
}

export interface ConferenceItem {
  id: string;
  name: string;
  status: ConferenceStatus;
  venue: string;
  city: string;
  doctors: string[];
  startDate: string;
  endDate: string;
  datesDisplay: string;
  startTime: string;
  endTime: string;
  timeDisplay: string;
  assignedEngineers: EngineerBadge[];
  notes?: string;
  dailyPlans?: DailyPlanItem[];
}

// Initial 9 conference records matching reference screenshot
const INITIAL_CONFERENCES: ConferenceItem[] = [
  {
    id: "conf-1",
    name: "Cairo Optical Fair (MIDO Cairo)",
    status: "Past",
    venue: "Egypt International Exhibition Center",
    city: "Cairo",
    doctors: ["Dr. Tarek Mounir"],
    startDate: "2026-09-12",
    endDate: "2026-09-14",
    datesDisplay: "Sep 12 – Sep 14, 2026",
    startTime: "12:00",
    endTime: "20:00",
    timeDisplay: "12:00 – 20:00",
    assignedEngineers: [{ initials: "MF", bg: "#7c3aed" }],
  },
  {
    id: "conf-2",
    name: "RetinaCam Live Demo Day",
    status: "Past",
    venue: "Rod El Farag Eye Hospital",
    city: "Cairo",
    doctors: ["Dr. Khaled El-Ansari"],
    startDate: "2026-10-22",
    endDate: "2026-10-22",
    datesDisplay: "Oct 22, 2026",
    startTime: "11:00",
    endTime: "16:00",
    timeDisplay: "11:00 – 16:00",
    assignedEngineers: [{ initials: "AM", bg: "#059669" }],
  },
  {
    id: "conf-3",
    name: "OCT Reading Training Session",
    status: "Ongoing",
    venue: "Dar El Oyoun — Training Lab",
    city: "Cairo",
    doctors: ["Dr. Amira Shawky", "Dr. Khaled El-Ansari"],
    startDate: "2026-10-26",
    endDate: "2026-10-27",
    datesDisplay: "Oct 26 – Oct 27, 2026",
    startTime: "09:00",
    endTime: "15:00",
    timeDisplay: "09:00 – 15:00",
    assignedEngineers: [
      { initials: "AM", bg: "#059669" },
      { initials: "SA", bg: "#e11d48" },
    ],
  },
  {
    id: "conf-4",
    name: "Phaco Hands-on Workshop",
    status: "Upcoming",
    venue: "ViewTec Training Center",
    city: "Cairo",
    doctors: ["Dr. Hossam El-Din Tarek"],
    startDate: "2026-10-28",
    endDate: "2026-10-28",
    datesDisplay: "Oct 28, 2026",
    startTime: "10:00",
    endTime: "14:00",
    timeDisplay: "10:00 – 14:00",
    assignedEngineers: [
      { initials: "MF", bg: "#7c3aed" },
      { initials: "KN", bg: "#d97706" },
    ],
  },
  {
    id: "conf-5",
    name: "EGOS Annual Ophthalmology Congress 2026",
    status: "Upcoming",
    venue: "Cairo International Convention Centre (CICC)",
    city: "Cairo",
    doctors: ["Dr. Yasser Abdel Ghani", "Dr. Amira Shawky"],
    startDate: "2026-10-29",
    endDate: "2026-10-31",
    datesDisplay: "Oct 29 – Oct 31, 2026",
    startTime: "09:00",
    endTime: "18:00",
    timeDisplay: "09:00 – 18:00",
    assignedEngineers: [
      { initials: "AM", bg: "#059669" },
      { initials: "MF", bg: "#7c3aed" },
      { initials: "KN", bg: "#d97706" },
    ],
  },
  {
    id: "conf-6",
    name: "Vision Care Expo 2026",
    status: "Upcoming",
    venue: "Egypt International Exhibition Center",
    city: "Cairo",
    doctors: ["Dr. Mona Farid", "Dr. Yasser Abdel Ghani"],
    startDate: "2026-11-08",
    endDate: "2026-11-10",
    datesDisplay: "Nov 8 – Nov 10, 2026",
    startTime: "10:00",
    endTime: "19:00",
    timeDisplay: "10:00 – 19:00",
    assignedEngineers: [
      { initials: "AM", bg: "#059669" },
      { initials: "SA", bg: "#e11d48" },
    ],
  },
  {
    id: "conf-7",
    name: "Pan-Arab Retina Forum",
    status: "Upcoming",
    venue: "Luxor International Conference Hall",
    city: "Luxor",
    doctors: ["Dr. Hossam El-Din Tarek", "Dr. Amira Shawky"],
    startDate: "2026-11-15",
    endDate: "2026-11-17",
    datesDisplay: "Nov 15 – Nov 17, 2026",
    startTime: "09:00",
    endTime: "17:00",
    timeDisplay: "09:00 – 17:00",
    assignedEngineers: [{ initials: "MF", bg: "#7c3aed" }],
  },
  {
    id: "conf-8",
    name: "Aswan Eye Care Forum",
    status: "Cancelled",
    venue: "Aswan Cultural Palace",
    city: "Aswan",
    doctors: ["Dr. Tarek Mounir"],
    startDate: "2026-11-27",
    endDate: "2026-11-28",
    datesDisplay: "Nov 27 – Nov 28, 2026",
    startTime: "10:00",
    endTime: "16:00",
    timeDisplay: "10:00 – 16:00",
    assignedEngineers: [{ initials: "KN", bg: "#d97706" }],
  },
  {
    id: "conf-9",
    name: "Alexandria Ophthalmology Summit",
    status: "Upcoming",
    venue: "Bibliotheca Alexandrina Conference Center",
    city: "Alexandria",
    doctors: ["Dr. Amira Shawky", "Dr. Hossam El-Din Tarek"],
    startDate: "2026-12-05",
    endDate: "2026-12-07",
    datesDisplay: "Dec 5 – Dec 7, 2026",
    startTime: "09:00",
    endTime: "17:00",
    timeDisplay: "09:00 – 17:00",
    assignedEngineers: [
      { initials: "AM", bg: "#059669" },
      { initials: "KN", bg: "#d97706" },
    ],
  },
];

export default function EventsPage() {
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [conferences, setConferences] = useState<ConferenceItem[]>([]);

  useEffect(() => {
    let active = true;
    conferencesService
      .list({ per_page: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setConferences(
          rows.map((c) => mapConferenceFromApi(c as Record<string, unknown>))
        );
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load conferences."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return resumePendingForTargetType(
      "conference",
      (targetId) => {
        setConferences((prev) =>
          prev.map((c) =>
            c.id === targetId && !c.notes
              ? { ...c, notes: "Transcribing voice note..." }
              : c
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await conferencesService.get(targetId);
          const freshText = String(latest.data?.notes ?? "").trim() || transcript;
          setConferences((prev) =>
            prev.map((c) => (c.id === targetId ? { ...c, notes: freshText } : c))
          );
        } catch {
          setConferences((prev) =>
            prev.map((c) => (c.id === targetId ? { ...c, notes: transcript } : c))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [filterDate, setFilterDate] = useState("All dates");
  const [filterStatus, setFilterStatus] = useState("All statuses");
  const [filterCity, setFilterCity] = useState("All cities");

  // Add Conference Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formName, setFormName] = useState("");
  const [formStartDate, setFormStartDate] = useState("2026-10-27");
  const [formEndDate, setFormEndDate] = useState("2026-10-27");
  const [formStartTime, setFormStartTime] = useState("09:00");
  const [formEndTime, setFormEndTime] = useState("17:00");
  const [formVenue, setFormVenue] = useState("");
  const [formCity, setFormCity] = useState("Cairo");
  const [formGeneralNotes, setFormGeneralNotes] = useState("");

  // Dynamic Daily Plans State
  const [dailyPlans, setDailyPlans] = useState<
    { doctorName: string; notes: string }[]
  >([{ doctorName: "", notes: "" }]);

  // Calculate day difference between start and end date (inclusive)
  const daysDifference = useMemo(() => {
    if (!formStartDate || !formEndDate) return 1;
    const s = new Date(formStartDate);
    const e = new Date(formEndDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
  }, [formStartDate, formEndDate]);

  // Generate date labels for each day
  const dateList = useMemo(() => {
    const list: { dayNumber: number; dateStr: string }[] = [];
    if (!formStartDate) return list;
    const start = new Date(formStartDate);
    if (isNaN(start.getTime())) return list;

    for (let i = 0; i < daysDifference; i++) {
      const current = new Date(start);
      current.setDate(start.getDate() + i);
      const formatted = current.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      list.push({
        dayNumber: i + 1,
        dateStr: formatted,
      });
    }
    return list;
  }, [formStartDate, daysDifference]);

  // Adjust daily plans array to match a new day count
  const adjustDailyPlans = (newDayCount: number) => {
    setDailyPlans((prev) => {
      const updated: { doctorName: string; notes: string }[] = [];
      for (let i = 0; i < newDayCount; i++) {
        updated.push(prev[i] || { doctorName: "", notes: "" });
      }
      return updated;
    });
  };

  // Helper: compute day count from two date strings
  const computeDayCount = (start: string, end: string) => {
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    const diffDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
  };

  const updateDailyPlan = (
    index: number,
    field: "doctorName" | "notes",
    val: string
  ) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleOpenAddModal = () => {
    setFormName("");
    setFormStartDate("2026-10-27");
    setFormEndDate("2026-10-27");
    setFormStartTime("09:00");
    setFormEndTime("17:00");
    setFormVenue("");
    setFormCity("Cairo");
    setFormGeneralNotes("");
    setDailyPlans([{ doctorName: "", notes: "" }]);
    setIsAddModalOpen(true);
  };

  const handleSaveConference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formVenue.trim()) {
      alert("Please fill in the required fields.");
      return;
    }

    const sDate = new Date(formStartDate);
    const eDate = new Date(formEndDate);
    const startFormatted = sDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const endFormatted = eDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const datesDisplay =
      formStartDate === formEndDate
        ? startFormatted
        : `${startFormatted.replace(", 2026", "")} – ${endFormatted}`;

    const doctorsFromPlans = dailyPlans
      .map((p) => p.doctorName.trim())
      .filter((d) => d.length > 0);
    const uniqueDoctors = Array.from(new Set(doctorsFromPlans));

    const plansPayload = dateList.map((d, idx) => ({
      dayNumber: d.dayNumber,
      dateStr: d.dateStr,
      doctorName: dailyPlans[idx]?.doctorName || "",
      notes: dailyPlans[idx]?.notes || "",
    }));

    const daysApiPayload = dateList.map((_, idx) => {
      const current = new Date(formStartDate);
      current.setDate(current.getDate() + idx);
      const isoDayDate = current.toISOString().slice(0, 10);
      return {
        day_date: isoDayDate,
        notes: dailyPlans[idx]?.notes || null,
      };
    });

    const existingNotes = formGeneralNotes.trim();
    let savedId = "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "conferences.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const merged = existingNotes ? `${existingNotes}\n${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => conferencesService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              conferencesService.update(id, {
                ...payload,
                notes: finalText,
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setConferences((prev) =>
                prev.map((c) => (c.id === id ? { ...c, notes: finalText } : c))
              );
            },
          });
        },
        { targetType: "conference", targetField: "notes" }
      );

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    const payload = {
      name: formName.trim(),
      venue: formVenue.trim(),
      city: formCity,
      start_date: formStartDate,
      end_date: formEndDate,
      start_time: formStartTime || null,
      end_time: formEndTime || null,
      notes: existingNotes || null,
      days: daysApiPayload,
      ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
    };

    try {
      const res = await conferencesService.create(payload);
      savedId = String(res.data?.id ?? "");
      resolveTargetId(savedId);
      const newConference: ConferenceItem = {
        id: savedId,
        name: formName.trim(),
        status: "Upcoming",
        venue: formVenue.trim(),
        city: formCity,
        doctors: uniqueDoctors,
        startDate: formStartDate,
        endDate: formEndDate,
        datesDisplay,
        startTime: formStartTime,
        endTime: formEndTime,
        timeDisplay: `${formStartTime} – ${formEndTime}`,
        assignedEngineers: [],
        notes: initialDisplayNotes,
        dailyPlans: plansPayload,
      };

      setConferences([newConference, ...conferences]);
      setIsAddModalOpen(false);
      emitToast("success", "Conference created.");
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save conference."
      );
    }
  };

  // Filtered conferences
  const filteredConferences = useMemo(() => {
    return conferences.filter((c) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = c.name.toLowerCase().includes(q);
        const matchVenue = c.venue.toLowerCase().includes(q);
        const matchCity = c.city.toLowerCase().includes(q);
        const matchDoctor = c.doctors.some((d) => d.toLowerCase().includes(q));
        if (!matchName && !matchVenue && !matchCity && !matchDoctor) return false;
      }

      // Status
      if (filterStatus !== "All statuses") {
        if (c.status !== filterStatus) return false;
      }

      // City
      if (filterCity !== "All cities") {
        if (c.city !== filterCity) return false;
      }

      // Dates
      if (filterDate === "Upcoming") {
        if (c.status !== "Upcoming" && c.status !== "Ongoing") return false;
      } else if (filterDate === "Past") {
        if (c.status !== "Past") return false;
      }

      return true;
    });
  }, [conferences, searchQuery, filterStatus, filterCity, filterDate]);

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Conferences & Events</h1>
       
        </div>

        <button
          type="button"
          className={styles.addConferenceBtn}
          onClick={handleOpenAddModal}
        >
          <FontAwesomeIcon icon={faPlus} />
          <span>Add Conference</span>
        </button>
      </div>

      {/* Filter and View Bar */}
      <div className={styles.filtersRow}>
        <div className={styles.searchWrapper}>
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            className={styles.searchIcon}
          />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search conferences, venues, cities"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* List / Calendar View Toggle */}
        <div className={styles.viewToggleGroup}>
          <button
            type="button"
            className={`${styles.viewToggleBtn} ${
              viewMode === "list" ? styles.viewToggleActive : ""
            }`}
            onClick={() => setViewMode("list")}
          >
            <FontAwesomeIcon icon={faTableCellsLarge} />
            <span>List View</span>
          </button>
          <button
            type="button"
            className={`${styles.viewToggleBtn} ${
              viewMode === "calendar" ? styles.viewToggleActive : ""
            }`}
            onClick={() => setViewMode("calendar")}
          >
            <FontAwesomeIcon icon={faCalendarWeek} />
            <span>Calendar View</span>
          </button>
        </div>

        {/* Dropdown Filters */}
        <div className={styles.filterSelectsGroup}>
          <select
            className={styles.filterSelect}
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          >
            <option value="All dates">All dates</option>
            <option value="Upcoming">Upcoming</option>
            <option value="Past">Past</option>
          </select>

          <select
            className={styles.filterSelect}
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="All statuses">All statuses</option>
            <option value="Ongoing">Ongoing</option>
            <option value="Upcoming">Upcoming</option>
            <option value="Past">Past</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            className={styles.filterSelect}
            value={filterCity}
            onChange={(e) => setFilterCity(e.target.value)}
          >
            <option value="All cities">All cities</option>
            <option value="Cairo">Cairo</option>
            <option value="Giza">Giza</option>
            <option value="Alexandria">Alexandria</option>
            <option value="Luxor">Luxor</option>
            <option value="Aswan">Aswan</option>
          </select>
        </div>
      </div>

      {/* Subheader */}
      <div className={styles.recordsCountText}>
        Showing {filteredConferences.length} of {conferences.length} conference
        records
      </div>

      {/* Main Content: List View vs Calendar View */}
      {viewMode === "list" ? (
        <div className={styles.conferencesGrid}>
          {filteredConferences.map((conf) => {
            const isOngoing = conf.status === "Ongoing";
            return (
              <div
                key={conf.id}
                className={`${styles.conferenceCard} ${
                  isOngoing ? styles.conferenceCardOngoing : ""
                }`}
              >
                <div>
                  {/* Card Header Row */}
                  <div className={styles.cardHeaderRow}>
                    <h3 className={styles.conferenceTitle}>{conf.name}</h3>

                    {conf.status === "Ongoing" ? (
                      <span className={styles.statusOngoing}>
                        <span className={styles.statusDotGreen} />
                        <span>Ongoing</span>
                      </span>
                    ) : conf.status === "Upcoming" ? (
                      <span className={styles.statusUpcoming}>Upcoming</span>
                    ) : conf.status === "Past" ? (
                      <span className={styles.statusPast}>Past</span>
                    ) : (
                      <span className={styles.statusCancelled}>Cancelled</span>
                    )}
                  </div>

                  {/* Info Rows */}
                  <div className={styles.cardInfoList} style={{ marginTop: 14 }}>
                    <div className={styles.infoRow}>
                      <FontAwesomeIcon
                        icon={faLocationDot}
                        className={styles.infoIconVenue}
                      />
                      <span>
                        {conf.venue} · {conf.city}
                      </span>
                    </div>

                    <div className={styles.infoRow}>
                      <FontAwesomeIcon
                        icon={faUserGroup}
                        className={styles.infoIconDoctor}
                      />
                      <span>{conf.doctors.join(", ")}</span>
                    </div>

                    {/* Schedule Pills */}
                    <div className={styles.schedulePillsRow}>
                      <span className={styles.datePill}>
                        <FontAwesomeIcon icon={faCalendarDays} />
                        <span>{conf.datesDisplay}</span>
                      </span>

                      {conf.timeDisplay && (
                        <span className={styles.timePill}>
                          <FontAwesomeIcon icon={faClock} />
                          <span>{conf.timeDisplay}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assigned Engineers Row */}
                <div className={styles.engineersRow}>
                  <div className={styles.engineerAvatarsGroup}>
                    {conf.assignedEngineers.map((eng, idx) => (
                      <div
                        key={idx}
                        className={styles.engineerAvatarMini}
                        style={{ backgroundColor: eng.bg }}
                        title={`Engineer: ${eng.initials}`}
                      >
                        {eng.initials}
                      </div>
                    ))}
                  </div>
                  <span>Assigned engineers</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Calendar View */
        <div className={styles.calendarContainer}>
          <div className={styles.calendarGrid}>
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className={styles.calendarDayHeader}>
                {day}
              </div>
            ))}

            {Array.from({ length: 35 }).map((_, i) => {
              const dayNum = ((i + 26) % 31) + 1;
              const matches = conferences.filter(
                (c) =>
                  c.datesDisplay.includes(`Oct ${dayNum}`) ||
                  c.datesDisplay.includes(`Nov ${dayNum}`) ||
                  c.datesDisplay.includes(`Sep ${dayNum}`)
              );

              return (
                <div key={i} className={styles.calendarDayCell}>
                  <span className={styles.calendarDayNumber}>{dayNum}</span>
                  {matches.map((m) => (
                    <div
                      key={m.id}
                      className={styles.calendarEventItem}
                      title={`${m.name} (${m.city})`}
                    >
                      {m.name}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= ADD CONFERENCE MODAL (Images 2 & 3) ================= */}
      {isAddModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Add Conference</h2>
                <p className={styles.modalSubtitle}>
                  Name, schedule and venue — then a doctor and short notes for
                  every day of the event. Shared with admins and engineers.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setIsAddModalOpen(false)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleSaveConference}
              style={{ display: "flex", flexDirection: "column", gap: 16 }}
            >
              {/* Conference Name */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Conference name <span className={styles.requiredStar}>*</span>
                </label>
                <input
                  type="text"
                  required
                  className={styles.input}
                  placeholder="e.g. EGOS Annual Ophthalmology Congress 2026"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              {/* SCHEDULE SECTION */}
              <div className={styles.sectionHeading}>SCHEDULE</div>
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className={styles.input}
                    value={formStartDate}
                    onChange={(e) => {
                      const newStart = e.target.value;
                      setFormStartDate(newStart);
                      const effectiveEnd = formEndDate < newStart ? newStart : formEndDate;
                      if (formEndDate < newStart) {
                        setFormEndDate(newStart);
                      }
                      adjustDailyPlans(computeDayCount(newStart, effectiveEnd));
                    }}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    End date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={formStartDate}
                    className={styles.input}
                    value={formEndDate}
                    onChange={(e) => {
                      const newEnd = e.target.value;
                      const effectiveEnd = newEnd < formStartDate ? formStartDate : newEnd;
                      if (newEnd < formStartDate) {
                        setFormEndDate(formStartDate);
                      } else {
                        setFormEndDate(newEnd);
                      }
                      adjustDailyPlans(computeDayCount(formStartDate, effectiveEnd));
                    }}
                  />
                  <span className={styles.fieldHelperText}>
                    Every day in the range gets its own form below.
                  </span>
                </div>
              </div>

              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Start time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>End time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                  />
                </div>
              </div>

              {/* DYNAMIC DAILY PLAN SECTION */}
              <div className={styles.sectionHeading}>
                DAILY PLAN {daysDifference} DAY
                {daysDifference > 1 ? "S" : ""}
              </div>

              <div className={styles.dailyPlanContainer}>
                {dateList.map((item, index) => (
                  <div key={item.dayNumber} className={styles.dailyPlanCard}>
                    <div className={styles.dailyPlanCardHeader}>
                      <span className={styles.dayPill}>
                        DAY {item.dayNumber}
                      </span>
                      <span className={styles.dayDateText}>{item.dateStr}</span>
                    </div>

                    <div className={styles.formRow}>
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>
                          Doctor name{" "}
                          <span className={styles.requiredStar}>*</span>
                        </label>
                        <input
                          type="text"
                          required
                          className={styles.input}
                          placeholder="e.g. Dr. Amira Shawky"
                          value={dailyPlans[index]?.doctorName || ""}
                          onChange={(e) =>
                            updateDailyPlan(index, "doctorName", e.target.value)
                          }
                        />
                      </div>

                      <div className={styles.formField}>
                        <label className={styles.formLabel}>
                          Notes <span className={styles.requiredStar}>*</span>
                        </label>
                        <div className={styles.textareaWrapper}>
                          <textarea
                            required
                            className={styles.textareaWithMic}
                            placeholder="Sessions, demos or follow-ups planned for this day..."
                            value={dailyPlans[index]?.notes || ""}
                            onChange={(e) =>
                              updateDailyPlan(index, "notes", e.target.value)
                            }
                          />
                          <VoiceRecorderButton
                            context="conferences.day_notes"
                            className={styles.micIcon}
                            onTranscript={(t) => {
                              const cur = dailyPlans[index]?.notes || "";
                              updateDailyPlan(
                                index,
                                "notes",
                                cur ? `${cur} ${t}` : t
                              );
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* LOCATION SECTION */}
              <div className={styles.sectionHeading}>LOCATION</div>
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Venue name <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    className={styles.input}
                    placeholder="e.g. Cairo International Convention Centre"
                    value={formVenue}
                    onChange={(e) => setFormVenue(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    City / area <span className={styles.requiredStar}>*</span>
                  </label>
                  <select
                    required
                    className={styles.input}
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                  >
                    <option value="Cairo">Cairo</option>
                    <option value="Giza">Giza</option>
                    <option value="Alexandria">Alexandria</option>
                    <option value="Luxor">Luxor</option>
                    <option value="Aswan">Aswan</option>
                    <option value="Mansoura">Mansoura</option>
                    <option value="Tanta">Tanta</option>
                  </select>
                </div>
              </div>

              {/* NOTES SECTION */}
              <div className={styles.sectionHeading}>NOTES</div>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Notes</label>
                <div className={styles.textareaWrapper}>
                  <textarea
                    className={styles.textareaWithMic}
                    placeholder="Logistics, key contacts, equipment to bring... (optional)"
                    value={formGeneralNotes}
                    onChange={(e) => setFormGeneralNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="conferences.notes"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setFormGeneralNotes((prev) => (prev ? `${prev}\n${t}` : t))
                    }
                  />
                </div>
                <span className={styles.fieldHelperText}>
                  Visible to admins and engineers on the record.
                </span>
              </div>

              {/* Modal Footer */}
              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Save conference</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
