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
  emitToast,
  mapTaskFromApi,
  mapTaskPriorityToApi,
  syncVoiceTranscriptToSavedRecord,
  tasksService,
} from "@/lib/api";
import { useVoice } from "@/context/VoiceContext";

interface CalendarTask {
  id: string;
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
  completed: boolean;
}

const initialTasks: CalendarTask[] = [
  {
    id: "task-1",
    dayIndex: 1, // Mon 26
    dateStr: "2026-10-26",
    title: "RetinaCam Duo — post-campaign follow-up",
    location: "Dar El Oyoun",
    startTime: "11:00",
    endTime: "12:30",
    startHourDecimal: 11.0,
    endHourDecimal: 12.5,
    priority: "Normal",
    completed: true,
  },
  {
    id: "task-2",
    dayIndex: 2, // Tue 27
    dateStr: "2026-10-27",
    title: "OCT Training — Day 2 attendance",
    location: "Dar El Oyoun",
    startTime: "09:00",
    endTime: "12:00",
    startHourDecimal: 9.0,
    endHourDecimal: 12.0,
    isEvent: true,
    priority: "High",
    completed: false,
  },
  {
    id: "task-3",
    dayIndex: 2, // Tue 27
    dateStr: "2026-10-27",
    title: "UltraScan — installation and setup",
    location: "Nour El Horreya Eye Clinic",
    startTime: "13:00",
    endTime: "14:00",
    startHourDecimal: 13.0,
    endHourDecimal: 14.0,
    priority: "Urgent",
    completed: false,
  },
  {
    id: "task-4",
    dayIndex: 2, // Tue 27
    dateStr: "2026-10-27",
    title: "Magrabi demo presentation",
    location: "ViewTec HQ — Heliopolis",
    startTime: "16:00",
    endTime: "17:00",
    startHourDecimal: 16.0,
    endHourDecimal: 17.0,
    priority: "Teal",
    completed: false,
  },
  {
    id: "task-5",
    dayIndex: 4, // Thu 29
    dateStr: "2026-10-29",
    title: "EGOS Congress — ViewTec booth duty",
    location: "Cairo International Convention Centre (CICC)",
    startTime: "09:00",
    endTime: "14:00",
    startHourDecimal: 9.0,
    endHourDecimal: 14.0,
    isEvent: true,
    priority: "High",
    completed: false,
  },
  {
    id: "task-6",
    dayIndex: 4, // Thu 29
    dateStr: "2026-10-29",
    title: "Dr. Amira Shawky meeting",
    location: "Magrabi Eye Center",
    startTime: "15:30",
    endTime: "16:30",
    startHourDecimal: 15.5,
    endHourDecimal: 16.5,
    priority: "Normal",
    completed: false,
  },
];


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
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [tasks, setTasks] = useState<CalendarTask[]>([]);
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);

  useEffect(() => {
    let active = true;
    tasksService
      .list({ per_page: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setTasks(rows.map((t) => mapTaskFromApi(t as Record<string, unknown>)));
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load tasks."
        );
      });
    return () => {
      active = false;
    };
  }, []);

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
  const [formDate, setFormDate] = useState("2026-10-27");
  const [formPriority, setFormPriority] = useState<CalendarTask["priority"]>("Normal");
  const [formStartTime, setFormStartTime] = useState("09:00");
  const [formEndTime, setFormEndTime] = useState("10:00");
  const [formCenter, setFormCenter] = useState("");

  // Current dynamic week days
  const currentWeekDays = useMemo(() => {
    // Base Sunday: Oct 25, 2026
    const sunday = new Date(2026, 9, 25);
    sunday.setDate(sunday.getDate() + weekOffset * 7);

    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    return dayNames.map((name, idx) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + idx);
      const isToday = weekOffset === 0 && idx === 2; // Tuesday Oct 27
      return {
        name,
        number: d.getDate(),
        isToday,
      };
    });
  }, [weekOffset]);

  // Dynamic week range text
  const weekRangeText = useMemo(() => {
    const sunday = new Date(2026, 9, 25);
    sunday.setDate(sunday.getDate() + weekOffset * 7);
    const saturday = new Date(sunday);
    saturday.setDate(sunday.getDate() + 6);

    const formatShort = (d: Date) =>
      d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${formatShort(sunday)} – ${formatShort(saturday)}, ${saturday.getFullYear()}`;
  }, [weekOffset]);

  const handleToggleTask = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    try {
      await tasksService.complete(id, { completed: nextCompleted });
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: nextCompleted } : t))
      );
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update task."
      );
    }
  };

  const handleOpenAddModal = () => {
    setEditingTaskId(null);
    setFormNote("");
    setFormDate("2026-10-27");
    setFormPriority("Normal");
    setFormStartTime("09:00");
    setFormEndTime("10:00");
    setFormCenter("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task: CalendarTask) => {
    setEditingTaskId(task.id);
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
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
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

    const payload = {
      note: existingNote || "Transcribing voice note...",
      task_date: formDate,
      start_time: formStartTime || null,
      end_time: formEndTime || null,
      center_text: formCenter.trim() || null,
      priority: mapTaskPriorityToApi(formPriority),
      ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
    };

    try {
      if (editingTaskId) {
        await tasksService.update(editingTaskId, payload);
        resolveTargetId(editingTaskId);
        setTasks((prev) =>
          prev.map((t) =>
            t.id === editingTaskId
              ? {
                  ...t,
                  dayIndex: dayIdx,
                  dateStr: formDate,
                  title: initialDisplayNote,
                  location: formCenter.trim() || "Local Center",
                  startTime: formStartTime,
                  endTime: formEndTime,
                  startHourDecimal: Math.max(8, startDec),
                  endHourDecimal: Math.max(startDec + 0.5, endDec),
                  priority: formPriority,
                }
              : t
          )
        );
        emitToast("success", "Task updated.");
      } else {
        const res = await tasksService.create(payload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newTask: CalendarTask = {
          id: savedId,
          dayIndex: dayIdx,
          dateStr: formDate,
          title: initialDisplayNote,
          location: formCenter.trim() || "Local Center",
          startTime: formStartTime,
          endTime: formEndTime,
          startHourDecimal: Math.max(8, startDec),
          endHourDecimal: Math.max(startDec + 0.5, endDec),
          priority: formPriority,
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
        matchStatus = !!t.isEvent;
      }

      return matchSearch && matchStatus;
    });
  }, [tasks, searchTerm, selectedStatus]);

  // Positioning calculations for the timeline
  // Grid covers 8 AM to 6 PM (10 hours total: 8, 9, 10, 11, 12, 13, 14, 15, 16, 17)
  const getTaskStyle = (task: CalendarTask) => {
    const minHour = 8;
    const totalHours = 10;
    const leftPercent = ((task.startHourDecimal - minHour) / totalHours) * 100;
    const widthPercent =
      ((task.endHourDecimal - task.startHourDecimal) / totalHours) * 100;

    return {
      left: `${Math.max(0, leftPercent)}%`,
      width: `${Math.min(100 - leftPercent, widthPercent)}%`,
    };
  };

  const getPriorityThemeClass = (p: CalendarTask["priority"]) => {
    switch (p) {
      case "High":
        return styles.themeHigh;
      case "Urgent":
        return styles.themeUrgent;
      case "Teal":
        return styles.themeTeal;
      case "Normal":
      default:
        return styles.themeNormal;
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
          <button
            type="button"
            className={styles.addTaskBtn}
            onClick={handleOpenAddModal}
          >
            <FontAwesomeIcon icon={faPlus} />
            <span>Add Task</span>
          </button>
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
              <div
                style={{
                  padding: "10px",
                  borderRight: "1px solid #eef2f6",
                }}
              />
              {timeSlots.map((slot) => (
                <div key={slot} className={styles.timeColHeader}>
                  {slot}
                </div>
              ))}
            </div>

            {/* Day Rows */}
            {currentWeekDays.map((day, dIdx) => {
              const dayTasks = filteredTasks.filter((t) => t.dayIndex === dIdx);

              return (
                <div key={day.name} className={styles.dayRow}>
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
                    {/* Red Current Time Indicator on Tuesday around 1:45 PM */}
                    {day.isToday && (
                      <div
                        className={styles.currentTimeIndicator}
                        style={{ left: "57.5%" }}
                      >
                        <div className={styles.currentTimeDot} />
                      </div>
                    )}

                    {/* Scheduled Task Cards */}
                    {dayTasks.map((task) => (
                      <div
                        key={task.id}
                        className={`${styles.taskCard} ${getPriorityThemeClass(
                          task.priority
                        )}`}
                        style={{ ...getTaskStyle(task), cursor: "pointer" }}
                        onClick={() => handleOpenEditModal(task)}
                      >
                        <div className={styles.taskTopRow}>
                          <div className={styles.taskTimeMeta}>
                            <span>
                              {task.startTime} – {task.endTime}
                            </span>
                            <span className={styles.taskDot} />
                            {task.isEvent && (
                              <span className={styles.eventBadge}>Event</span>
                            )}
                          </div>

                          {/* Completion Checkbox */}
                          <div
                            onClick={(e) => handleToggleTask(task.id, e)}
                            style={{ cursor: "pointer", display: "flex" }}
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
                        <div className={styles.taskLocation}>
                          {task.location}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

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
                  required
                  placeholder="Type to search centers..."
                  className={styles.input}
                  value={formCenter}
                  onChange={(e) => setFormCenter(e.target.value)}
                />
                <span className={styles.assignedText}>
                  Assigned to: Ahmed Mahmoud (you) — engineers always create tasks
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
