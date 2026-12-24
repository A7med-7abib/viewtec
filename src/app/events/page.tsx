"use client";

import React, { useState, useMemo, useEffect } from "react";
import styles from "./events.module.css";
import {
  ApiRequestError,
  conferencesService,
  type ConferenceDayDoctorEntry,
  doctorsService,
  emitToast,
  extractLookupNames,
  extractName,
  formatShortDate,
  mapConferenceFromApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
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
  faPen,
  faTrashCan,
} from "@fortawesome/free-solid-svg-icons";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";
import MapLocationPicker, {
  type ResolvedPlace,
} from "../_Components/MapLocationPicker/MapLocationPicker";
import { canEditModule } from "@/lib/permissions";

// --- TYPES ---
export type ConferenceStatus = "Ongoing" | "Upcoming" | "Past" | "Cancelled";

export interface DailyPlanItem {
  dayNumber: number;
  rawDate?: string;
  dateStr: string;
  doctorName: string;
  doctorNames?: string[];
  doctors?: ConferenceDayDoctorEntry[];
  notes: string;
}

export interface DailyPlanDoctorForm {
  doctorName: string;
  doctorPhone: string;
  isInterested: boolean;
  notes: string;
}

export interface DailyPlanFormState {
  doctors: DailyPlanDoctorForm[];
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
  address?: string;
  mapUrl?: string;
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
  canUpdate?: boolean;
  canDelete?: boolean;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function EventsPage() {
  const { lookups, user } = useAuth();
  const canEditConferences = canEditModule(user, "conferences");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [conferences, setConferences] = useState<ConferenceItem[]>([]);
  const [calendarDemos, setCalendarDemos] = useState<Array<Record<string, unknown>>>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  useRealtimeRefresh(["conferences", "doctors", "demos"], () =>
    setRealtimeTick((t) => t + 1)
  );
  const [doctorRecords, setDoctorRecords] = useState<Array<Record<string, unknown>>>([]);

  const availableCities = useMemo(() => {
    const fromLookups = extractLookupNames(lookups?.governorates);
    const fromConferences = conferences.map((c) => c.city).filter(Boolean);
    return Array.from(new Set([...fromLookups, ...fromConferences]));
  }, [lookups?.governorates, conferences]);

  const doctorSuggestions = useMemo(
    () => extractLookupNames(doctorRecords),
    [doctorRecords]
  );

  useEffect(() => {
    let active = true;
    const now = new Date();
    const fromIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const toIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

    Promise.all([
      conferencesService.list({ per_page: 50 }),
      doctorsService.list({ per_page: 100 }).catch(() => ({ data: [] })),
      conferencesService.calendar({ from: fromIso, to: toIso }).catch(() => ({ data: {} })),
    ])
      .then(([res, doctorsRes, calRes]) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setConferences(
          rows.map((c) => mapConferenceFromApi(c as Record<string, unknown>))
        );
        if (Array.isArray(doctorsRes.data)) {
          setDoctorRecords(doctorsRes.data as Array<Record<string, unknown>>);
        }
        const calObj = ((calRes as { data?: unknown })?.data ?? calRes ?? {}) as Record<string, unknown>;
        if (Array.isArray(calObj.demos)) {
          setCalendarDemos(calObj.demos as Array<Record<string, unknown>>);
        }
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
  }, [realtimeTick]);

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

  // Add / Edit Conference Modal State & Detail Drawer State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingConferenceId, setEditingConferenceId] = useState<string | null>(null);
  const [viewingConference, setViewingConference] = useState<ConferenceItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formStartDate, setFormStartDate] = useState(() => getTodayIso());
  const [formEndDate, setFormEndDate] = useState(() => getTodayIso());
  const [formStartTime, setFormStartTime] = useState("09:00");
  const [formEndTime, setFormEndTime] = useState("17:00");
  const [formVenue, setFormVenue] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formMapUrl, setFormMapUrl] = useState("");
  const [formPlaceId, setFormPlaceId] = useState<string | null>(null);
  const [formLat, setFormLat] = useState<number | null>(null);
  const [formLng, setFormLng] = useState<number | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [formGeneralNotes, setFormGeneralNotes] = useState("");

  // Dynamic Daily Plans State
  const [dailyPlans, setDailyPlans] = useState<DailyPlanFormState[]>([
    { doctors: [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }], notes: "" },
  ]);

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

  // Generate date labels for each day using local calendar math to avoid UTC drift
  const dateList = useMemo(() => {
    const list: { dayNumber: number; dateStr: string; isoDate: string }[] = [];
    if (!formStartDate) return list;
    const [sy, sm, sd] = formStartDate.split("-").map(Number);
    if (!sy || !sm || !sd) return list;

    for (let i = 0; i < daysDifference; i++) {
      const current = new Date(sy, sm - 1, sd + i);
      const formatted = current.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      const isoDate = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`;
      list.push({
        dayNumber: i + 1,
        dateStr: formatted,
        isoDate,
      });
    }
    return list;
  }, [formStartDate, daysDifference]);

  // Adjust daily plans array to match a new day count
  const adjustDailyPlans = (newDayCount: number) => {
    setDailyPlans((prev) => {
      const updated: DailyPlanFormState[] = [];
      for (let i = 0; i < newDayCount; i++) {
        updated.push(
          prev[i] || {
            doctors: [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }],
            notes: "",
          }
        );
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

  const addDoctorToDay = (dayIndex: number) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }],
        notes: "",
      };
      copy[dayIndex] = {
        ...cur,
        doctors: [...cur.doctors, { doctorName: "", doctorPhone: "", isInterested: false, notes: "" }],
      };
      return copy;
    });
  };

  const removeDoctorFromDay = (dayIndex: number, doctorIndex: number) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false }],
        notes: "",
      };
      if (cur.doctors.length <= 1) return prev;
      copy[dayIndex] = {
        ...cur,
        doctors: cur.doctors.filter((_, idx) => idx !== doctorIndex),
      };
      return copy;
    });
  };

  const updateDoctorNameInDay = (dayIndex: number, doctorIndex: number, val: string) => {
    const matchedDoc = doctorRecords.find(
      (r) => String(r.name ?? "").trim().toLowerCase() === val.trim().toLowerCase()
    );
    const matchedPhone = matchedDoc?.phone ? String(matchedDoc.phone) : "";
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false }],
        notes: "",
      };
      const nextDoctors = [...cur.doctors];
      const prevRow = nextDoctors[doctorIndex] || {
        doctorName: "",
        doctorPhone: "",
        isInterested: false,
      };
      nextDoctors[doctorIndex] = {
        ...prevRow,
        doctorName: val,
        doctorPhone: matchedPhone || prevRow.doctorPhone,
      };
      copy[dayIndex] = { ...cur, doctors: nextDoctors };
      return copy;
    });
  };

  const updateDoctorPhoneInDay = (dayIndex: number, doctorIndex: number, val: string) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false }],
        notes: "",
      };
      const nextDoctors = [...cur.doctors];
      const prevRow = nextDoctors[doctorIndex] || {
        doctorName: "",
        doctorPhone: "",
        isInterested: false,
      };
      nextDoctors[doctorIndex] = { ...prevRow, doctorPhone: val };
      copy[dayIndex] = { ...cur, doctors: nextDoctors };
      return copy;
    });
  };

  const updateDoctorInterestedInDay = (
    dayIndex: number,
    doctorIndex: number,
    checked: boolean
  ) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false }],
        notes: "",
      };
      const nextDoctors = [...cur.doctors];
      const prevRow = nextDoctors[doctorIndex] || {
        doctorName: "",
        doctorPhone: "",
        isInterested: false,
        notes: "",
      };
      nextDoctors[doctorIndex] = { ...prevRow, isInterested: checked };
      copy[dayIndex] = { ...cur, doctors: nextDoctors };
      return copy;
    });
  };

  const updateDoctorNotesInDay = (
    dayIndex: number,
    doctorIndex: number,
    val: string
  ) => {
    setDailyPlans((prev) => {
      const copy = [...prev];
      const cur = copy[dayIndex] || {
        doctors: [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }],
        notes: "",
      };
      const nextDoctors = [...cur.doctors];
      const prevRow = nextDoctors[doctorIndex] || {
        doctorName: "",
        doctorPhone: "",
        isInterested: false,
        notes: "",
      };
      nextDoctors[doctorIndex] = { ...prevRow, notes: val };
      copy[dayIndex] = { ...cur, doctors: nextDoctors };
      return copy;
    });
  };

  const handleMapResolved = (place: ResolvedPlace) => {
    setMapError(null);
    if (place.map_url) setFormMapUrl(place.map_url);
    setFormPlaceId(place.google_place_id ?? null);
    setFormLat(typeof place.lat === "number" ? place.lat : null);
    setFormLng(typeof place.lng === "number" ? place.lng : null);
    if (place.venue || place.name) setFormVenue(String(place.venue ?? place.name));
    if (place.city || place.governorate_name) {
      setFormCity(String(place.city ?? place.governorate_name));
    }
    if (place.address) setFormAddress(place.address);
  };

  const handleOpenAddModal = () => {
    const todayIso = getTodayIso();
    setEditingConferenceId(null);
    setFormName("");
    setFormStartDate(todayIso);
    setFormEndDate(todayIso);
    setFormStartTime("09:00");
    setFormEndTime("17:00");
    setFormVenue("");
    setFormCity(availableCities[0] ?? "");
    setFormAddress("");
    setFormMapUrl("");
    setFormPlaceId(null);
    setFormLat(null);
    setFormLng(null);
    setMapError(null);
    setFormGeneralNotes("");
    setDailyPlans([{ doctors: [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }], notes: "" }]);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (conf: ConferenceItem) => {
    const startIso = conf.startDate.slice(0, 10) || getTodayIso();
    const endIso = (conf.endDate || conf.startDate).slice(0, 10) || startIso;
    const dayCount = computeDayCount(startIso, endIso);
    const prefilled: DailyPlanFormState[] = [];
    for (let i = 0; i < dayCount; i++) {
      const dp = conf.dailyPlans?.[i];
      const docs: DailyPlanDoctorForm[] =
        dp?.doctors && dp.doctors.length > 0
          ? dp.doctors
              .filter((d) => Boolean(d.doctorName))
              .map((d) => ({
                doctorName: d.doctorName,
                doctorPhone: d.doctorPhone ?? "",
                isInterested: Boolean(d.isInterested),
                notes: d.notes ?? "",
              }))
          : dp?.doctorNames && dp.doctorNames.length > 0
            ? dp.doctorNames.filter(Boolean).map((name) => ({
                doctorName: name,
                doctorPhone: "",
                isInterested: false,
                notes: "",
              }))
            : dp?.doctorName
              ? [{ doctorName: dp.doctorName, doctorPhone: "", isInterested: false, notes: "" }]
              : [];
      prefilled.push({
        doctors:
          docs.length > 0
            ? docs
            : [{ doctorName: "", doctorPhone: "", isInterested: false, notes: "" }],
        notes: dp?.notes || "",
      });
    }
    setEditingConferenceId(conf.id);
    setFormName(conf.name);
    setFormStartDate(startIso);
    setFormEndDate(endIso);
    setFormStartTime(conf.startTime.slice(0, 5) || "09:00");
    setFormEndTime(conf.endTime.slice(0, 5) || "17:00");
    setFormVenue(conf.venue);
    setFormCity(conf.city);
    setFormAddress(conf.address || "");
    setFormMapUrl(conf.mapUrl || "");
    setFormPlaceId(null);
    setFormLat(null);
    setFormLng(null);
    setMapError(null);
    setFormGeneralNotes(conf.notes || "");
    setDailyPlans(prefilled);
    setViewingConference(null);
    setIsAddModalOpen(true);
  };

  const handleDeleteConference = async (conf: ConferenceItem) => {
    if (!confirm(`Delete conference "${conf.name}"?`)) return;
    try {
      await conferencesService.remove(conf.id);
      setConferences((prev) => prev.filter((c) => c.id !== conf.id));
      setViewingConference((cur) => (cur && cur.id === conf.id ? null : cur));
      emitToast("success", "Conference deleted.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to delete conference."
      );
    }
  };

  const handleSaveConference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formVenue.trim()) {
      alert("Please fill in the required fields.");
      return;
    }

    const startFormatted = formatShortDate(formStartDate);
    const endFormatted = formatShortDate(formEndDate);
    const datesDisplay =
      formStartDate === formEndDate
        ? startFormatted
        : `${startFormatted} – ${endFormatted}`;

    const plansPayload: DailyPlanItem[] = dateList.map((d, idx) => {
      const filledDoctors = (dailyPlans[idx]?.doctors ?? [])
        .map((doc) => ({
          ...doc,
          doctorName: doc.doctorName.trim(),
          doctorPhone: doc.doctorPhone.trim(),
        }))
        .filter((doc) => doc.doctorName.length > 0);
      return {
        dayNumber: d.dayNumber,
        rawDate: d.isoDate,
        dateStr: d.dateStr,
        doctorName: filledDoctors.map((doc) => doc.doctorName).join(", "),
        doctorNames: filledDoctors.map((doc) => doc.doctorName),
        doctors: filledDoctors.map((doc) => {
          const matchedId = resolveLookupId(doctorRecords, doc.doctorName, 0);
          return {
            doctorId: matchedId > 0 ? matchedId : null,
            doctorName: doc.doctorName,
            doctorPhone: doc.doctorPhone || null,
            isInterested: doc.isInterested,
            notes: doc.notes.trim() || undefined,
          };
        }),
        notes: "",
      };
    });

    if (plansPayload.some((p) => (p.doctorNames ?? []).length === 0)) {
      emitToast("error", "Please select or enter at least one doctor for each day.");
      return;
    }

    const uniqueDoctors = Array.from(
      new Set(plansPayload.flatMap((p) => p.doctorNames ?? []).filter(Boolean))
    );

    const daysApiPayload = dateList.map((d, idx) => {
      const filledDoctors = (dailyPlans[idx]?.doctors ?? [])
        .map((doc) => ({
          ...doc,
          doctorName: doc.doctorName.trim(),
          doctorPhone: doc.doctorPhone.trim(),
        }))
        .filter((doc) => doc.doctorName.length > 0);
      const mappedDoctors = filledDoctors.map((doc) => {
        const matchedDoctorId = resolveLookupId(doctorRecords, doc.doctorName, 0);
        return matchedDoctorId > 0
          ? {
              doctor_id: matchedDoctorId,
              doctor_phone: doc.doctorPhone || null,
              is_interested: doc.isInterested,
              notes: doc.notes.trim() || null,
            }
          : {
              doctor_name: doc.doctorName,
              doctor_phone: doc.doctorPhone || null,
              is_interested: doc.isInterested,
              notes: doc.notes.trim() || null,
            };
      });
      return {
        day_date: d.isoDate,
        doctors: mappedDoctors,
        notes: null,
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
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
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
      address: formAddress.trim() || null,
      map_url: formMapUrl.trim() || null,
      ...(formPlaceId ? { google_place_id: formPlaceId } : {}),
      ...(formLat !== null ? { lat: formLat } : {}),
      ...(formLng !== null ? { lng: formLng } : {}),
      start_date: formStartDate,
      end_date: formEndDate,
      start_time: formStartTime || null,
      end_time: formEndTime || null,
      notes: existingNotes || null,
      days: daysApiPayload,
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
        : {}),
    };

    try {
      const isEditing = Boolean(editingConferenceId);
      const res = isEditing
        ? await conferencesService.update(editingConferenceId!, payload)
        : await conferencesService.create(payload);
      savedId = String(res.data?.id ?? editingConferenceId ?? "");
      resolveTargetId(savedId);
      const savedConference: ConferenceItem = res.data
        ? mapConferenceFromApi(res.data as Record<string, unknown>)
        : {
            id: savedId,
            name: formName.trim(),
            status: "Upcoming",
            venue: formVenue.trim(),
            city: formCity,
            address: formAddress.trim() || undefined,
            mapUrl: formMapUrl.trim() || undefined,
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

      if (isEditing) {
        setConferences((prev) =>
          prev.map((c) => (c.id === savedConference.id ? savedConference : c))
        );
        emitToast("success", "Conference updated.");
      } else {
        setConferences([savedConference, ...conferences]);
        emitToast("success", "Conference created.");
      }
      setEditingConferenceId(null);
      setIsAddModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors) {
        const dup =
          err.errors.map_url_hash?.[0] ??
          err.errors.google_place_id?.[0] ??
          err.errors.map_url?.[0];
        if (dup) {
          setMapError(
            /unique|taken|already/i.test(dup)
              ? "This location is already registered."
              : dup
          );
        }
      }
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

        {canEditConferences && (
          <button
            type="button"
            className={styles.addConferenceBtn}
            onClick={handleOpenAddModal}
          >
            <FontAwesomeIcon icon={faPlus} />
            <span>Add Conference</span>
          </button>
        )}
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
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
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
                style={{ cursor: "pointer" }}
                onClick={() => setViewingConference(conf)}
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

                {/* Assigned Engineers & Edit Action Row */}
                <div
                  className={styles.engineersRow}
                  style={{ justifyContent: "space-between" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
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

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {canEditConferences && conf.canUpdate !== false && (
                      <button
                        type="button"
                        className={styles.cancelBtn}
                        style={{ padding: "4px 10px", fontSize: 11.5 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditModal(conf);
                        }}
                      >
                        <FontAwesomeIcon icon={faPen} style={{ marginRight: 5 }} />
                        <span>Edit</span>
                      </button>
                    )}
                    {conf.canDelete === true && (
                      <button
                        type="button"
                        className={styles.cancelBtn}
                        style={{
                          padding: "4px 9px",
                          fontSize: 11.5,
                          color: "#dc2626",
                          borderColor: "#fecaca",
                        }}
                        title="Delete conference"
                        aria-label="Delete conference"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteConference(conf);
                        }}
                      >
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    )}
                  </div>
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

            {(() => {
              const now = new Date();
              const year = now.getFullYear();
              const month = now.getMonth();
              const firstDayOfMonth = new Date(year, month, 1);
              const gridStart = new Date(year, month, 1 - firstDayOfMonth.getDay());
              return Array.from({ length: 35 }).map((_, i) => {
                const cellDate = new Date(gridStart);
                cellDate.setDate(gridStart.getDate() + i);
                const dayNum = cellDate.getDate();
                const cellIso = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
                const matches = conferences.filter((c) => {
                  const s = c.startDate.slice(0, 10);
                  const e = (c.endDate || c.startDate).slice(0, 10);
                  return s && cellIso >= s && cellIso <= e;
                });

                const demoMatches = calendarDemos.filter((d) => {
                  const s = String(d.start_date ?? "").slice(0, 10);
                  const e = String(d.end_date ?? d.start_date ?? "").slice(0, 10);
                  return s && cellIso >= s && cellIso <= e;
                });

                return (
                  <div key={cellIso} className={styles.calendarDayCell}>
                    <span className={styles.calendarDayNumber}>{dayNum}</span>
                    {matches.map((m) => (
                      <div
                        key={m.id}
                        className={styles.calendarEventItem}
                        style={{ cursor: "pointer" }}
                        title={
                          m.doctors.length > 0
                            ? `${m.name} (${m.city}) — ${m.doctors.join(", ")}`
                            : `${m.name} (${m.city})`
                        }
                        onClick={() => setViewingConference(m)}
                      >
                        {m.name}
                      </div>
                    ))}
                    {demoMatches.map((d, di) => (
                      <div
                        key={`demo-${String(d.id ?? di)}`}
                        className={styles.calendarEventItem}
                        style={{
                          backgroundColor: "#ffedd5",
                          color: "#9a3412",
                          borderColor: "#fed7aa",
                        }}
                        title={`Demo: ${extractName(d.center, "")} — ${extractName(d.product, "")}`}
                      >
                        Demo: {extractName(d.product, extractName(d.center, "Demo"))}
                      </div>
                    ))}
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* ================= CONFERENCE DETAIL DRAWER / MODAL ================= */}
      {viewingConference && (
        <div
          className={styles.modalOverlay}
          onClick={() => setViewingConference(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>{viewingConference.name}</h2>
                <p className={styles.modalSubtitle}>
                  {viewingConference.venue}
                  {viewingConference.city ? ` · ${viewingConference.city}` : ""}
                  {viewingConference.address ? ` — ${viewingConference.address}` : ""}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setViewingConference(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className={styles.schedulePillsRow}>
              <span className={styles.datePill}>
                <FontAwesomeIcon icon={faCalendarDays} />
                <span>{viewingConference.datesDisplay}</span>
              </span>
              {viewingConference.timeDisplay && (
                <span className={styles.timePill}>
                  <FontAwesomeIcon icon={faClock} />
                  <span>{viewingConference.timeDisplay}</span>
                </span>
              )}
              <span className={styles.statusUpcoming}>
                {viewingConference.status}
              </span>
            </div>

            {viewingConference.notes && (
              <div className={styles.formField}>
                <div className={styles.sectionHeading}>NOTES</div>
                <p style={{ fontSize: 13.5, color: "#334155", margin: 0, lineHeight: 1.5 }}>
                  {viewingConference.notes}
                </p>
              </div>
            )}

            <div className={styles.sectionHeading}>
              DAILY PLAN ({viewingConference.dailyPlans?.length ?? 0} DAY
              {(viewingConference.dailyPlans?.length ?? 0) === 1 ? "" : "S"})
            </div>

            <div className={styles.dailyPlanContainer}>
              {(viewingConference.dailyPlans ?? []).length > 0 ? (
                (viewingConference.dailyPlans ?? []).map((dp) => {
                  const dayDoctors: ConferenceDayDoctorEntry[] =
                    dp.doctors && dp.doctors.length > 0
                      ? dp.doctors.filter((d) => Boolean(d.doctorName))
                      : dp.doctorNames && dp.doctorNames.length > 0
                        ? dp.doctorNames.map((name) => ({
                            doctorId: null,
                            doctorName: name,
                            doctorPhone: null,
                            isInterested: false,
                          }))
                        : dp.doctorName
                          ? dp.doctorName
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((name) => ({
                                doctorId: null,
                                doctorName: name,
                                doctorPhone: null,
                                isInterested: false,
                              }))
                          : [];
                  return (
                    <div key={dp.dayNumber} className={styles.dailyPlanCard}>
                      <div className={styles.dailyPlanCardHeader}>
                        <span className={styles.dayPill}>DAY {dp.dayNumber}</span>
                        <span className={styles.dayDateText}>{dp.dateStr}</span>
                      </div>
                      {dayDoctors.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {dayDoctors.map((doc, ci) => (
                            <div
                              key={`${dp.dayNumber}-doc-${ci}`}
                              style={{
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "6px 10px",
                                borderRadius: 8,
                                backgroundColor: "#ffffff",
                                border: "1px solid #e2e8f0",
                              }}
                            >
                              <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a" }}>
                                    {doc.doctorName}
                                  </span>
                                  {doc.doctorPhone && (
                                    <span style={{ fontSize: 12, color: "#64748b" }}>
                                      {doc.doctorPhone}
                                    </span>
                                  )}
                                </div>
                                {doc.notes && (
                                  <span style={{ fontSize: 12, color: "#475569", lineHeight: 1.4 }}>
                                    {doc.notes}
                                  </span>
                                )}
                              </div>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: 9999,
                                  backgroundColor: doc.isInterested ? "#ecfdf5" : "#f1f5f9",
                                  color: doc.isInterested ? "#059669" : "#64748b",
                                  border: doc.isInterested
                                    ? "1px solid #a7f3d0"
                                    : "1px solid #e2e8f0",
                                }}
                              >
                                {doc.isInterested ? "Interested" : "Not Interested"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {dp.notes && (
                        <p style={{ fontSize: 13, color: "#475569", margin: 0, lineHeight: 1.45 }}>
                          {dp.notes}
                        </p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p style={{ fontSize: 13, color: "#64748b", margin: 0 }}>
                  No daily sessions recorded.
                </p>
              )}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setViewingConference(null)}
              >
                Close
              </button>
              {viewingConference.canDelete === true && (
                <button
                  type="button"
                  className={styles.cancelBtn}
                  style={{ color: "#dc2626", borderColor: "#fecaca" }}
                  onClick={() => void handleDeleteConference(viewingConference)}
                >
                  <FontAwesomeIcon icon={faTrashCan} style={{ marginRight: 6 }} />
                  <span>Delete</span>
                </button>
              )}
              {canEditConferences && viewingConference.canUpdate !== false && (
                <button
                  type="button"
                  className={styles.saveBtn}
                  onClick={() => handleOpenEditModal(viewingConference)}
                >
                  <FontAwesomeIcon icon={faPen} />
                  <span>Edit conference</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT CONFERENCE MODAL (Images 2 & 3) ================= */}
      {isAddModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => {
            setIsAddModalOpen(false);
            setEditingConferenceId(null);
          }}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingConferenceId ? "Edit Conference" : "Add Conference"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Name, schedule and venue — then one or more doctors and short
                  notes for every day of the event. Shared with admins and engineers.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingConferenceId(null);
                }}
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
                <datalist id="events-doctors-list">
                  {doctorSuggestions.map((doc) => (
                    <option key={doc} value={doc} />
                  ))}
                </datalist>

                {dateList.map((item, index) => {
                  const dayDoctors = dailyPlans[index]?.doctors ?? [
                    { doctorName: "", doctorPhone: "", isInterested: false },
                  ];
                  return (
                    <div key={item.dayNumber} className={styles.dailyPlanCard}>
                      <div className={styles.dailyPlanCardHeader}>
                        <span className={styles.dayPill}>
                          DAY {item.dayNumber}
                        </span>
                        <span className={styles.dayDateText}>{item.dateStr}</span>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        <div className={styles.formField}>
                          <label className={styles.formLabel}>
                            Doctors <span className={styles.requiredStar}>*</span>
                          </label>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {dayDoctors.map((docRow, docIdx) => (
                              <div
                                key={`${item.dayNumber}-doc-input-${docIdx}`}
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 8,
                                  padding: "10px",
                                  borderRadius: 10,
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #e2e8f0",
                                }}
                              >
                                <div
                                  style={{
                                    display: "grid",
                                    gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) auto auto",
                                    alignItems: "center",
                                    gap: 8,
                                  }}
                                >
                                  <input
                                    type="text"
                                    list="events-doctors-list"
                                    required={docIdx === 0}
                                    className={styles.input}
                                    placeholder="Select or type doctor name"
                                    value={docRow.doctorName}
                                    onChange={(e) =>
                                      updateDoctorNameInDay(index, docIdx, e.target.value)
                                    }
                                  />
                                  <input
                                    type="tel"
                                    className={styles.input}
                                    placeholder="Doctor phone"
                                    value={docRow.doctorPhone}
                                    onChange={(e) =>
                                      updateDoctorPhoneInDay(index, docIdx, e.target.value)
                                    }
                                  />
                                  <label
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 6,
                                      fontSize: 12.5,
                                      fontWeight: 600,
                                      color: "#334155",
                                      whiteSpace: "nowrap",
                                      cursor: "pointer",
                                      margin: 0,
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={docRow.isInterested}
                                      onChange={(e) =>
                                        updateDoctorInterestedInDay(
                                          index,
                                          docIdx,
                                          e.target.checked
                                        )
                                      }
                                    />
                                    <span>Interested</span>
                                  </label>
                                  {dayDoctors.length > 1 && (
                                    <button
                                      type="button"
                                      className={styles.closeIconBtn}
                                      title="Remove doctor"
                                      aria-label="Remove doctor"
                                      onClick={() => removeDoctorFromDay(index, docIdx)}
                                    >
                                      <FontAwesomeIcon icon={faXmark} />
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="Doctor notes (discussion, follow-up, interests...)"
                                  value={docRow.notes || ""}
                                  onChange={(e) =>
                                    updateDoctorNotesInDay(index, docIdx, e.target.value)
                                  }
                                />
                              </div>
                            ))}
                            <div>
                              <button
                                type="button"
                                className={styles.cancelBtn}
                                style={{
                                  padding: "6px 12px",
                                  fontSize: 12,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  color: "#059669",
                                  borderColor: "#a7f3d0",
                                  backgroundColor: "#ecfdf5",
                                }}
                                onClick={() => addDoctorToDay(index)}
                              >
                                <FontAwesomeIcon icon={faPlus} />
                                <span>Add another doctor</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* LOCATION SECTION */}
              <div className={styles.sectionHeading}>LOCATION</div>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Google Maps Location</label>
                <MapLocationPicker
                  value={formMapUrl}
                  onChange={setFormMapUrl}
                  onResolved={handleMapResolved}
                  error={mapError}
                  onClearError={() => setMapError(null)}
                  wrapperClassName={styles.mapInputWrapper}
                  inputClassName={styles.input}
                  buttonClassName={styles.mapPinBtn}
                  helperClassName={styles.fieldHelperText}
                  placeholder="Paste Google Maps link, coordinates, or venue name"
                />
              </div>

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
                    <option value="">Select city...</option>
                    {availableCities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Address</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Street address (auto-filled from Google Maps if available)"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                />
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
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingConferenceId(null);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>
                    {editingConferenceId ? "Update conference" : "Save conference"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
