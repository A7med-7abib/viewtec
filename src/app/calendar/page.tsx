"use client";

import React, { useState, useMemo, useEffect } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDay,
  faPlus,
  faChevronLeft,
  faChevronRight,
  faChevronDown,
  faXmark,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./calendar.module.css";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";
import {
  ApiRequestError,
  calendarService,
  centersService,
  conferencesService,
  emitToast,
  extractConferenceDayDoctors,
  extractName,
  formatShortDate,
  getCenterDisplayLabel,
  mapCalendarItemFromApi,
  mapTaskFromApi,
  mapTaskPriorityToApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
  tasksService,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { useVoice } from "@/context/VoiceContext";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";

interface CalendarTask {
  id: string;
  sourceId?: string;
  itemType?: "task" | "demo" | "conference";
  dayIndex: number; // 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
  dateStr: string; // e.g. "2026-10-27"
  title: string;
  location: string;
  startTime: string; // "11:00"
  endTime: string; // "12:30"
  startHourDecimal: number; // 11.0
  endHourDecimal: number; // 12.5
  isEvent?: boolean;
  priority: "Normal" | "High" | "Urgent" | "Teal" | "Low";
  createdByRole?: "admin" | "engineer";
  completed: boolean;
  dayDoctorNames?: string[];
  dayDoctorName?: string;
  engineerId?: number | null;
  engineerName?: string;
}

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const timeSlots = [
  "8 AM",
  "9 AM",
  "10 AM",
  "11 AM",
  "12 PM",
  "1 PM",
  "2 PM",
  "3 PM",
  "4 PM",
  "5 PM",
];

export default function CalendarPage() {
  const { user, lookups } = useAuth();
  const isAdmin = user?.role === "admin";
  const canEditTasks = canEditModule(user, "tasks");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [tasks, setTasks] = useState<CalendarTask[]>([]);
  const [calendarDemosById, setCalendarDemosById] = useState<Record<string, Record<string, unknown>>>({});
  const [calendarConfsById, setCalendarConfsById] = useState<Record<string, Record<string, unknown>>>({});
  const [viewingDemo, setViewingDemo] = useState<Record<string, unknown> | null>(null);
  const [viewingConference, setViewingConference] = useState<Record<string, unknown> | null>(null);
  const [calendarRefreshTick, setCalendarRefreshTick] = useState(0);
  useRealtimeRefresh(["tasks", "demos", "conferences", "centers"], () =>
    setCalendarRefreshTick((t) => t + 1)
  );
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedEngineerId, setSelectedEngineerId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);

  // Current dynamic week days
  const currentWeekDays = useMemo(() => {
    const today = new Date();
    const todayIso = toLocalIsoDate(today);
    const sunday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - today.getDay() + weekOffset * 7
    );

    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    return dayNames.map((name, idx) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + idx);
      const iso = toLocalIsoDate(d);
      return {
        name,
        number: d.getDate(),
        iso,
        isToday: iso === todayIso,
      };
    });
  }, [weekOffset]);

  const weekStartIso = currentWeekDays[0]?.iso ?? toLocalIsoDate(new Date());

  useEffect(() => {
    const onRefresh = () => setCalendarRefreshTick((n) => n + 1);
    window.addEventListener("viewtec:calendar-refresh", onRefresh);
    return () => window.removeEventListener("viewtec:calendar-refresh", onRefresh);
  }, []);

  useEffect(() => {
    let active = true;
    centersService
      .list({ per_page: 100 })
      .then((centersRes) => {
        if (active && Array.isArray(centersRes.data)) {
          setCenterRecords(centersRes.data as Array<Record<string, unknown>>);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    calendarService
      .get({
        week: weekStartIso,
        ...(isAdmin && selectedEngineerId
          ? { engineer_id: Number(selectedEngineerId) }
          : {}),
      })
      .then((calRes) => {
        if (!active) return;
        const items = Array.isArray(calRes.items) ? calRes.items : [];
        if (items.length > 0) {
          setTasks(items.map((it) => mapCalendarItemFromApi(it)));
        } else {
          const rawTasks = Array.isArray(calRes.tasks) ? calRes.tasks : [];
          setTasks(rawTasks.map((t) => mapTaskFromApi(t)));
        }

        const demosMap: Record<string, Record<string, unknown>> = {};
        if (Array.isArray(calRes.demos)) {
          calRes.demos.forEach((d) => {
            if (d.id !== undefined) demosMap[String(d.id)] = d;
          });
        }
        setCalendarDemosById(demosMap);

        const confsMap: Record<string, Record<string, unknown>> = {};
        if (Array.isArray(calRes.conferences)) {
          calRes.conferences.forEach((c) => {
            if (c.id !== undefined) confsMap[String(c.id)] = c;
          });
        }
        setCalendarConfsById(confsMap);
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load calendar."
        );
      });
    return () => {
      active = false;
    };
  }, [weekStartIso, calendarRefreshTick, isAdmin, selectedEngineerId]);

  useEffect(() => {
    return resumePendingForTargetType(
      "task",
      (targetId) => {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === targetId ? { ...t, title: "Transcribing voice note..." } : t
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await tasksService.get(targetId);
          const freshText = String(latest.data?.note ?? "").trim() || transcript;
          setTasks((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, title: freshText } : t))
          );
        } catch {
          setTasks((prev) =>
            prev.map((t) => (t.id === targetId ? { ...t, title: transcript } : t))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formNote, setFormNote] = useState("");
  const [formDate, setFormDate] = useState(() => toLocalIsoDate(new Date()));
  const [formPriority, setFormPriority] = useState<CalendarTask["priority"]>("Normal");
  const [formStartTime, setFormStartTime] = useState("09:00");
  const [formEndTime, setFormEndTime] = useState("10:00");
  const [formCenter, setFormCenter] = useState("");

  // Dynamic week range text
  const weekRangeText = useMemo(() => {
    if (currentWeekDays.length < 7) return "";
    const sunday = new Date(`${currentWeekDays[0].iso}T00:00:00`);
    const saturday = new Date(`${currentWeekDays[6].iso}T00:00:00`);

    const formatShort = (d: Date) =>
      d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${formatShort(sunday)} – ${formatShort(saturday)}, ${saturday.getFullYear()}`;
  }, [currentWeekDays]);

  const handleToggleTask = async (task: CalendarTask, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canEditTasks || task.itemType === "demo" || task.itemType === "conference") {
      return;
    }
    const taskId = task.sourceId || task.id;
    const nextCompleted = !task.completed;
    try {
      await tasksService.complete(taskId, { completed: nextCompleted });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
      );
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update task."
      );
    }
  };

  const handleOpenAddModal = () => {
    if (!canEditTasks) return;
    setEditingTaskId(null);
    setFormNote("");
    setFormDate(toLocalIsoDate(new Date()));
    setFormPriority("Normal");
    setFormStartTime("09:00");
    setFormEndTime("10:00");
    setFormCenter("");
    setIsModalOpen(true);
  };

  const handleCardClick = (task: CalendarTask) => {
    const srcId = task.sourceId || task.id;
    if (task.itemType === "demo") {
      const detail = calendarDemosById[srcId] ?? {
        id: srcId,
        title: task.title,
        location: task.location,
        start_date: task.dateStr,
        start_time: task.startTime,
      };
      setViewingDemo(detail);
      return;
    }
    if (task.itemType === "conference") {
      const detail = calendarConfsById[srcId] ?? {
        id: srcId,
        name: task.title,
        venue: task.location,
        start_date: task.dateStr,
        start_time: task.startTime,
        end_time: task.endTime,
        day_doctor_names: task.dayDoctorNames,
      };
      setViewingConference(detail);
      if (!Array.isArray(detail.days) && srcId) {
        conferencesService
          .get(srcId)
          .then((res) => {
            if (!res.data) return;
            const full = res.data as Record<string, unknown>;
            setCalendarConfsById((prev) => ({ ...prev, [srcId]: full }));
            setViewingConference((cur) =>
              cur && String(cur.id ?? "") === srcId ? full : cur
            );
          })
          .catch(() => {});
      }
      return;
    }
    if (!canEditTasks) return;
    setEditingTaskId(srcId);
    setFormNote(task.title);
    setFormDate(task.dateStr);
    setFormPriority(task.priority);
    setFormStartTime(task.startTime);
    setFormEndTime(task.endTime);
    setFormCenter(task.location);
    setIsModalOpen(true);
  };

  const handleDeleteTask = async () => {
    if (editingTaskId) {
      try {
        await tasksService.remove(editingTaskId);
        setTasks((prev) => prev.filter((t) => t.id !== editingTaskId));
        setIsModalOpen(false);
        emitToast("success", "Task deleted.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete task."
        );
      }
    }
  };

  const parseTimeToDecimal = (timeStr: string) => {
    const parts = timeStr.split(":");
    const hours = parseInt(parts[0], 10) || 8;
    const minutes = parseInt(parts[1], 10) || 0;
    return hours + minutes / 60;
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();

    const startDec = parseTimeToDecimal(formStartTime);
    const endDec = parseTimeToDecimal(formEndTime);

    const d = new Date(formDate + "T00:00:00");
    const dayIdx = isNaN(d.getDay()) ? 2 : d.getDay();

    const existingNote = formNote.trim();
    let savedId = editingTaskId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "tasks.note",
        async (transcript, tid) => {
          if (!savedId) return;
          const merged = existingNote ? `${existingNote} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => tasksService.get(id),
            extractText: (data) => String(data.note ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              tasksService.update(id, {
                ...payload,
                note: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "note" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setTasks((prev) =>
                prev.map((t) => (t.id === id ? { ...t, title: finalText } : t))
              );
            },
          });
        },
        { targetType: "task", targetField: "note" }
      );

    if (!existingNote && !hasPendingVoice) return;

    const initialDisplayNote =
      existingNote || (hasPendingVoice ? "Transcribing voice note..." : "");

    const matchedCenterId = formCenter.trim()
      ? resolveLookupId(centerRecords, formCenter.trim(), 0)
      : 0;

    const payload = {
      note: existingNote || "Transcribing voice note...",
      task_date: formDate,
      start_time: formStartTime || null,
      end_time: formEndTime || null,
      center_id: matchedCenterId > 0 ? matchedCenterId : null,
      center_text: formCenter.trim() || null,
      priority: mapTaskPriorityToApi(formPriority),
      ...(transcriptionId
        ? { voice_transcription_id: transcriptionId, voice_transcription_field: "note" }
        : {}),
    };

    try {
      if (editingTaskId) {
        const res = await tasksService.update(editingTaskId, payload);
        resolveTargetId(editingTaskId);
        const mapped = res.data
          ? mapTaskFromApi(res.data as Record<string, unknown>)
          : {
              id: editingTaskId,
              dayIndex: dayIdx,
              dateStr: formDate,
              title: initialDisplayNote,
              location: formCenter.trim(),
              startTime: formStartTime,
              endTime: formEndTime,
              startHourDecimal: Math.max(8, startDec),
              endHourDecimal: Math.max(startDec + 0.5, endDec),
              priority: formPriority,
              completed: false,
            };
        setTasks((prev) =>
          prev.map((t) =>
            (t.sourceId || t.id) === editingTaskId && (t.itemType ?? "task") === "task"
              ? { ...t, ...mapped }
              : t
          )
        );
        emitToast("success", "Task updated.");
      } else {
        const res = await tasksService.create(payload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newTask: CalendarTask = res.data
          ? mapTaskFromApi(res.data as Record<string, unknown>)
          : {
              id: savedId,
              dayIndex: dayIdx,
              dateStr: formDate,
              title: initialDisplayNote,
              location: formCenter.trim(),
              startTime: formStartTime,
              endTime: formEndTime,
              startHourDecimal: Math.max(8, startDec),
              endHourDecimal: Math.max(startDec + 0.5, endDec),
              priority: formPriority,
              createdByRole: isAdmin ? "admin" : "engineer",
              completed: false,
            };
        setTasks([...tasks, newTask]);
        emitToast("success", "Task created.");
      }
      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save task."
      );
    }
  };

  // Filtered Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        t.title.toLowerCase().includes(search) ||
        t.location.toLowerCase().includes(search);

      let matchStatus = true;
      if (selectedStatus === "completed") {
        matchStatus = t.completed;
      } else if (selectedStatus === "pending") {
        matchStatus = !t.completed;
      } else if (selectedStatus === "events") {
        matchStatus = t.itemType === "conference" || t.itemType === "demo" || !!t.isEvent;
      }

      return matchSearch && matchStatus;
    });
  }, [tasks, searchTerm, selectedStatus]);

const TIMELINE_MIN_HOUR = 8;
const TIMELINE_MAX_HOUR = 18;
const TIMELINE_TOTAL_HOURS = TIMELINE_MAX_HOUR - TIMELINE_MIN_HOUR;
const LANE_GAP = 6;
const TIMELINE_PAD_Y = 6;
const EMPTY_DAY_HEIGHT = 54;

interface PackedCalendarTask {
  task: CalendarTask;
  laneIndex: number;
  clampedStart: number;
  clampedEnd: number;
}

function getCardHeight(task: CalendarTask, isAdmin: boolean): number {
  const itemType = task.itemType ?? (task.isEvent ? "conference" : "task");
  const hasLocation = Boolean(task.location);
  const hasEngineer = Boolean(isAdmin && task.engineerName);
  const hasConfDoctors = Boolean(
    itemType === "conference" &&
      (task.dayDoctorNames?.length || task.dayDoctorName)
  );
  const extraLines =
    (hasLocation ? 1 : 0) + (hasEngineer ? 1 : 0) + (hasConfDoctors ? 1 : 0);

  if (extraLines <= 1) return 58;
  if (extraLines === 2) return 72;
  return 86;
}

/**
 * Assigns non-overlapping horizontal lanes to tasks within the same day
 * and computes compact per-lane heights so rows stay tight without clipping.
 */
function packDayTasks(
  dayTasks: CalendarTask[],
  isAdmin: boolean
): {
  packed: PackedCalendarTask[];
  laneTops: number[];
  laneHeights: number[];
  rowHeight: number;
} {
  if (dayTasks.length === 0) {
    return {
      packed: [],
      laneTops: [],
      laneHeights: [],
      rowHeight: EMPTY_DAY_HEIGHT,
    };
  }

  const sorted = [...dayTasks].sort((a, b) => {
    if (a.startHourDecimal !== b.startHourDecimal) {
      return a.startHourDecimal - b.startHourDecimal;
    }
    const durA = a.endHourDecimal - a.startHourDecimal;
    const durB = b.endHourDecimal - b.startHourDecimal;
    return durB - durA;
  });

  const laneEnds: number[] = [];
  const laneHeights: number[] = [];
  const packed: PackedCalendarTask[] = [];

  for (const task of sorted) {
    const clampedStart = Math.max(
      TIMELINE_MIN_HOUR,
      Math.min(TIMELINE_MAX_HOUR - 0.5, task.startHourDecimal)
    );
    const clampedEnd = Math.max(
      clampedStart + 0.5,
      Math.min(TIMELINE_MAX_HOUR, task.endHourDecimal)
    );
    // Reserve at least 1 hour visually so narrow cards match min-width without colliding
    const visualEnd = Math.min(
      TIMELINE_MAX_HOUR,
      Math.max(clampedEnd, clampedStart + 1.0)
    );
    const cardHeight = getCardHeight(task, isAdmin);

    let assignedLane = laneEnds.findIndex((end) => end <= clampedStart + 0.001);
    if (assignedLane === -1) {
      assignedLane = laneEnds.length;
      laneEnds.push(visualEnd);
      laneHeights.push(cardHeight);
    } else {
      laneEnds[assignedLane] = visualEnd;
      laneHeights[assignedLane] = Math.max(laneHeights[assignedLane], cardHeight);
    }

    packed.push({ task, laneIndex: assignedLane, clampedStart, clampedEnd });
  }

  const laneTops: number[] = [];
  let cursorY = TIMELINE_PAD_Y;
  for (let i = 0; i < laneHeights.length; i++) {
    laneTops.push(cursorY);
    cursorY += laneHeights[i] + LANE_GAP;
  }

  const rowHeight = cursorY - LANE_GAP + TIMELINE_PAD_Y;
  return { packed, laneTops, laneHeights, rowHeight };
}

  // Positioning calculations for the timeline
  // Grid covers 8 AM to 6 PM (10 hours total: 8..18)
  const getTaskStyle = (
    clampedStart: number,
    clampedEnd: number,
    topPx: number,
    heightPx: number
  ): React.CSSProperties => {
    const leftPercent =
      ((clampedStart - TIMELINE_MIN_HOUR) / TIMELINE_TOTAL_HOURS) * 100;
    const widthPercent =
      ((clampedEnd - clampedStart) / TIMELINE_TOTAL_HOURS) * 100;
    const safeLeftPercent = Math.min(leftPercent, 100 - Math.max(widthPercent, 10));

    return {
      left: `calc(${safeLeftPercent}% + 2px)`,
      width: `calc(${widthPercent}% - 4px)`,
      top: `${topPx}px`,
      height: `${heightPx}px`,
    };
  };

  const getTaskThemeClass = (task: CalendarTask) => {
    const itemType = task.itemType ?? (task.isEvent ? "conference" : "task");
    if (itemType === "conference" || task.isEvent) {
      return `bg-success-subtle text-success-emphasis ${styles.themeEvent}`;
    }
    if (itemType === "demo") {
      return `bg-warning-subtle text-warning-emphasis ${styles.themeDemo}`;
    }
    if (task.createdByRole === "admin") {
      return `bg-danger-subtle text-danger-emphasis ${styles.themeAdmin}`;
    }
    return `bg-primary-subtle text-primary-emphasis ${styles.themeEngineer}`;
  };

  const getPriorityLineClass = (priority: CalendarTask["priority"]) => {
    switch (priority) {
      case "Urgent":
        return styles.prioUrgent;
      case "High":
        return styles.prioHigh;
      case "Low":
        return styles.prioLow;
      case "Normal":
      default:
        return styles.prioNormal;
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Weekly Plan</h1>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.todayBtn}
            onClick={() => setWeekOffset(0)}
          >
            <FontAwesomeIcon icon={faCalendarDay} />
            <span>Today</span>
          </button>
          {canEditTasks && (
            <button
              type="button"
              className={styles.addTaskBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Add Task</span>
            </button>
          )}
        </div>
      </div>

      {/* Calendar Card */}
      <div className={styles.calendarCard}>
        {/* Toolbar */}
        <div className={styles.calendarToolbar}>
          <div className={styles.weekNavGroup}>
            <button
              type="button"
              className={styles.navArrowBtn}
              title="Previous week"
              onClick={() => setWeekOffset((w) => w - 1)}
            >
              <FontAwesomeIcon icon={faChevronLeft} />
            </button>
            <span className={styles.weekRangeText}>
              {weekRangeText}
            </span>
            <button
              type="button"
              className={styles.navArrowBtn}
              title="Next week"
              onClick={() => setWeekOffset((w) => w + 1)}
            >
              <FontAwesomeIcon icon={faChevronRight} />
            </button>
          </div>

          <div className={styles.toolbarRight}>
            {isAdmin && (
              <div className={styles.statusSelectWrapper}>
                <select
                  className={styles.statusSelect}
                  value={selectedEngineerId}
                  onChange={(e) => setSelectedEngineerId(e.target.value)}
                  aria-label="Filter by engineer"
                >
                  <option value="">All Engineers</option>
                  {((lookups?.engineers ?? []) as Array<Record<string, unknown>>).map(
                    (eng) => (
                      <option key={String(eng.id)} value={String(eng.id)}>
                        {String(eng.name ?? "")}
                      </option>
                    )
                  )}
                </select>
                <FontAwesomeIcon
                  icon={faChevronDown}
                  className={styles.selectChevron}
                />
              </div>
            )}

            <div className={styles.statusSelectWrapper}>
              <select
                className={styles.statusSelect}
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="events">Events only</option>
              </select>
              <FontAwesomeIcon
                icon={faChevronDown}
                className={styles.selectChevron}
              />
            </div>

            <div className={styles.searchBox}>
              <input
                type="text"
                placeholder="Search notes, centers..."
                className={styles.searchInput}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Calendar Grid View */}
        <div className={styles.gridScrollWrapper}>
          <div className={styles.calendarGrid}>
            {/* Time Header Row */}
            <div className={styles.timeHeaderRow}>
              <div className={styles.timeCornerHeader} />
              {timeSlots.map((slot) => (
                <div key={slot} className={styles.timeColHeader}>
                  {slot}
                </div>
              ))}
            </div>

            {/* Day Rows */}
            {currentWeekDays.map((day) => {
              const dayTasks = filteredTasks.filter(
                (t) => t.dateStr.slice(0, 10) === day.iso
              );
              const { packed, laneTops, laneHeights, rowHeight } = packDayTasks(
                dayTasks,
                isAdmin
              );

              return (
                <div
                  key={day.name}
                  className={styles.dayRow}
                  style={{ minHeight: `${rowHeight}px` }}
                >
                  {/* Left Day Label Column */}
                  <div
                    className={`${styles.dayLabelCol} ${
                      day.isToday ? styles.todayCol : ""
                    }`}
                  >
                    <span className={styles.dayName}>{day.name}</span>
                    <span className={styles.dayNumber}>{day.number}</span>
                    {day.isToday && (
                      <span className={styles.todayBadge}>Today</span>
                    )}
                  </div>

                  {/* Right Timeline Area */}
                  <div className={styles.timelineCol}>
                    {/* Scheduled Task Cards */}
                    {packed.map(({ task, laneIndex, clampedStart, clampedEnd }) => {
                      const itemType = task.itemType ?? (task.isEvent ? "conference" : "task");
                      const isTask = itemType === "task";
                      const confDoctorsLabel =
                        itemType === "conference"
                          ? task.dayDoctorNames?.length
                            ? task.dayDoctorNames.join(", ")
                            : task.dayDoctorName || ""
                          : "";
                      return (
                        <div
                          key={task.id}
                          className={`${styles.taskCard} ${getTaskThemeClass(task)} ${getPriorityLineClass(task.priority)}`}
                          style={getTaskStyle(
                            clampedStart,
                            clampedEnd,
                            laneTops[laneIndex],
                            laneHeights[laneIndex]
                          )}
                          title={
                            confDoctorsLabel
                              ? `${task.title} — ${confDoctorsLabel}`
                              : task.title
                          }
                          onClick={() => handleCardClick(task)}
                        >
                          <div className={styles.taskTopRow}>
                            <div className={styles.taskTimeMeta}>
                              <span className={styles.taskTimeText}>
                                {task.startTime}–{task.endTime}
                              </span>
                              <span className={styles.taskDot} />
                              {itemType === "demo" && (
                                <span className={styles.demoBadge}>Demo</span>
                              )}
                              {itemType === "conference" && (
                                <span className={styles.eventBadge}>Event</span>
                              )}
                            </div>

                            {/* Completion Checkbox (Tasks only) */}
                            {isTask && canEditTasks && (
                              <div
                                onClick={(e) => void handleToggleTask(task, e)}
                                className={styles.taskCheckWrap}
                              >
                                {task.completed ? (
                                  <div className={styles.taskCheckedIcon}>
                                    <FontAwesomeIcon icon={faCheck} />
                                  </div>
                                ) : (
                                  <input
                                    type="checkbox"
                                    checked={false}
                                    onChange={() => {}}
                                    className={styles.taskCheckbox}
                                  />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Task Title */}
                          <div
                            className={`${styles.taskTitle} ${
                              task.completed ? styles.taskCompletedTitle : ""
                            }`}
                          >
                            {task.title}
                          </div>

                          {/* Location */}
                          {task.location && (
                            <div className={styles.taskLocation}>
                              {task.location}
                            </div>
                          )}
                          {isAdmin && task.engineerName && (
                            <div className={styles.taskEngineer}>
                              {task.engineerName}
                            </div>
                          )}
                          {itemType === "conference" && confDoctorsLabel && (
                            <div className={styles.taskSubMeta}>
                              {confDoctorsLabel}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================= DEMO DETAILS MODAL ================= */}
      {viewingDemo && (
        <div className={styles.modalOverlay} onClick={() => setViewingDemo(null)}>
          <div
            className={styles.modalContent}
            style={{ maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Demo Details</h2>
                <p className={styles.modalSubtitle}>
                  {extractName(viewingDemo.center, String(viewingDemo.location ?? "Scheduled Demo"))}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setViewingDemo(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8 }}>
              <div><strong>Product:</strong> {extractName(viewingDemo.product, "—")}</div>
              <div><strong>Doctor:</strong> {extractName(viewingDemo.doctor, "—")}</div>
              <div><strong>Engineer:</strong> {extractName(viewingDemo.engineer, "—")}</div>
              <div><strong>Date:</strong> {formatShortDate(viewingDemo.start_date) || "—"} {viewingDemo.start_time ? `· ${String(viewingDemo.start_time)}` : ""}</div>
              <div><strong>Location:</strong> {String(viewingDemo.location ?? "—")}</div>
              <div><strong>Status:</strong> {String(viewingDemo.status_label ?? viewingDemo.status ?? "Scheduled")}</div>
              {Boolean(viewingDemo.notes) && (
                <div><strong>Notes:</strong> {String(viewingDemo.notes)}</div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={() => setViewingDemo(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= CONFERENCE DETAILS MODAL ================= */}
      {viewingConference && (
        <div className={styles.modalOverlay} onClick={() => setViewingConference(null)}>
          <div
            className={styles.modalContent}
            style={{ maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {String(viewingConference.name ?? "Conference Details")}
                </h2>
                <p className={styles.modalSubtitle}>
                  {String(viewingConference.venue ?? "")}{" "}
                  {viewingConference.city ? `· ${String(viewingConference.city)}` : ""}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setViewingConference(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8 }}>
              <div>
                <strong>Dates:</strong> {formatShortDate(viewingConference.start_date) || "—"}
                {viewingConference.end_date && viewingConference.end_date !== viewingConference.start_date
                  ? ` – ${formatShortDate(viewingConference.end_date)}`
                  : ""}
              </div>
              <div>
                <strong>Time:</strong> {String(viewingConference.start_time ?? "09:00")} – {String(viewingConference.end_time ?? "17:00")}
              </div>
              <div>
                <strong>Status:</strong> {String(viewingConference.status_label ?? viewingConference.status ?? "Upcoming")}
              </div>
              {Boolean(viewingConference.notes) && (
                <div><strong>Notes:</strong> {String(viewingConference.notes)}</div>
              )}
              {Array.isArray(viewingConference.days) && viewingConference.days.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <strong>Daily Plan:</strong>
                  {(viewingConference.days as Array<Record<string, unknown>>).map((day, idx) => {
                    const dayDocs = extractConferenceDayDoctors(day);
                    return (
                      <div
                        key={String(day.id ?? idx)}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 8,
                          backgroundColor: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#0f172a" }}>
                          Day {idx + 1} · {formatShortDate(day.day_date) || String(day.day_date ?? "")}
                        </div>
                        {dayDocs.length > 0 && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {dayDocs.map((doc, ci) => (
                              <div
                                key={`${idx}-doc-${ci}`}
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                  padding: "5px 9px",
                                  borderRadius: 8,
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #e2e8f0",
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span style={{ fontSize: 12, fontWeight: 600, color: "#0f172a" }}>
                                    {doc.doctorName}
                                  </span>
                                  {doc.doctorPhone && (
                                    <span style={{ fontSize: 11.5, color: "#64748b" }}>
                                      {doc.doctorPhone}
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
                        {Boolean(day.notes) && (
                          <div style={{ fontSize: 12.5, color: "#475569" }}>
                            {String(day.notes)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.cancelBtn} onClick={() => setViewingConference(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD TASK MODAL (Matching Image 2) ================= */}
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
                <h2 className={styles.modalTitle}>{editingTaskId ? "Edit Task" : "Add Task"}</h2>
                <p className={styles.modalSubtitle}>
                  Note, center, time and priority — saved straight to the weekly
                  plan.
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
            <form onSubmit={handleSaveTask}>
            {/* Center / Hospital * */}
              <div className={styles.formField} style={{ marginTop: "16px" }}>
                <label className={styles.formLabel}>
                  Center / hospital <span className={styles.requiredStar}>*</span>
                </label>
                <input
                  type="text"
                  list="calendar-centers-list"
                  required
                  placeholder="Type to search centers..."
                  className={styles.input}
                  value={formCenter}
                  onChange={(e) => setFormCenter(e.target.value)}
                />
                <datalist id="calendar-centers-list">
                  {centerRecords.map((c) => (
                    <option key={String(c.id)} value={getCenterDisplayLabel(c)} />
                  ))}
                </datalist>
                <span className={styles.assignedText}>
                  Assigned to: {user?.name || "You"} — engineers always create tasks
                  under their own calendar.
                </span>
              </div>
            
            
             
              {/* Date & Priority */}
              <div className={styles.formGrid} style={{ marginTop: "16px" }}>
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

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Priority <span className={styles.requiredStar}>*</span>
                  </label>
                  <select
                    className={styles.input}
                    value={formPriority}
                    onChange={(e) =>
                      setFormPriority(
                        e.target.value as CalendarTask["priority"]
                      )
                    }
                  >
                    <option value="Normal">Normal</option>
                    <option value="Low">Low</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>

                  <div className={styles.priorityLegend}>
                    <span className={styles.legendItem}>
                      <span
                        className={styles.legendDot}
                        style={{ backgroundColor: "#94a3b8" }}
                      />
                      <span>Low</span>
                    </span>
                    <span className={styles.legendItem}>
                      <span
                        className={styles.legendDot}
                        style={{ backgroundColor: "#0ca678" }}
                      />
                      <span>Normal</span>
                    </span>
                    <span className={styles.legendItem}>
                      <span
                        className={styles.legendDot}
                        style={{ backgroundColor: "#ea580c" }}
                      />
                      <span>High</span>
                    </span>
                    <span className={styles.legendItem}>
                      <span
                        className={styles.legendDot}
                        style={{ backgroundColor: "#e11d48" }}
                      />
                      <span>Urgent</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Start time & End time */}
              <div className={styles.formGrid} style={{ marginTop: "16px" }}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start time <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="time"
                    required
                    className={styles.input}
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    End time <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="time"
                    required
                    className={styles.input}
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                  />
                  <span className={styles.helperText}>
                    Must be after the start time.
                  </span>
                </div>
              </div>

               {/* Note * */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Note <span className={styles.requiredStar}>*</span>
                </label>
                <div className={styles.notesWrapper}>
                  <textarea
                    placeholder="e.g. RetinaCam Duo — post-campaign follow-up"
                    className={styles.textarea}
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="tasks.note"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setFormNote((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>


              {/* Modal Footer */}
              <div className={styles.modalFooter}>
                {editingTaskId && (
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={handleDeleteTask}
                  >
                    Delete task
                  </button>
                )}
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>{editingTaskId ? "Update task" : "Save task"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
