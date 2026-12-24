"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import styles from "./details.module.css";
import {
  adminUsersService,
  ApiRequestError,
  emitToast,
  extractLookupNames,
  formatShortDate,
  mapEngineerFromApi,
  resolveLookupId,
  tasksService,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
  faPen,
  faXmark,
  faCheck,
  faPlus,
  faEnvelope,
  faPhone,
  faCalendarDays,
  faHeartPulse,
} from "@fortawesome/free-solid-svg-icons";

import type {
  Engineer,
  ScheduleTask,
  EngineerVisit,
  EngineerTrip,
} from "../teamData";

const TIME_HOURS = [
  { label: "8 AM", hour: 8 },
  { label: "9 AM", hour: 9 },
  { label: "10 AM", hour: 10 },
  { label: "11 AM", hour: 11 },
  { label: "12 PM", hour: 12 },
  { label: "1 PM", hour: 13 },
  { label: "2 PM", hour: 14 },
  { label: "3 PM", hour: 15 },
  { label: "4 PM", hour: 16 },
  { label: "5 PM", hour: 17 },
];

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function EngineerDetailsContent() {
  const { lookups } = useAuth();
  const searchParams = useSearchParams();
  const engineerIdParam = searchParams.get("id") || "";
  const availableRegions = useMemo(
    () => extractLookupNames(lookups?.regions),
    [lookups?.regions]
  );

  // State
  const [currentEngineer, setCurrentEngineer] = useState<Engineer | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(() => Boolean(engineerIdParam));
  const [tasks, setTasks] = useState<ScheduleTask[]>([]);
  const [visits, setVisits] = useState<EngineerVisit[]>([]);
  const [trips, setTrips] = useState<EngineerTrip[]>([]);
  const [weekOffset, setWeekOffset] = useState(0);

  const weekDays = useMemo(() => {
    const today = new Date();
    const todayIso = toLocalIsoDate(today);
    const sunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + weekOffset * 7);
    const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    return dayNames.map((name, dayIndex) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + dayIndex);
      const iso = toLocalIsoDate(d);
      return {
        name,
        dateNum: String(d.getDate()),
        monthShort: d.toLocaleDateString("en-US", { month: "short" }),
        iso,
        isToday: iso === todayIso,
        dayIndex,
      };
    });
  }, [weekOffset]);

  const weekRangeText = useMemo(() => {
    if (weekDays.length < 7) return "";
    const start = new Date(`${weekDays[0].iso}T00:00:00`);
    const end = new Date(`${weekDays[6].iso}T00:00:00`);
    const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`;
  }, [weekDays]);

  const [activeTab, setActiveTab] = useState<"weekly" | "visits" | "transportation">("weekly");
  const [activeView, setActiveView] = useState<"week" | "day" | "month">("week");
  const [selectedTask, setSelectedTask] = useState<ScheduleTask | null>(null);

  // Modals
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  // New task form state
  const [newTaskDay, setNewTaskDay] = useState(2);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskSubtitle, setNewTaskSubtitle] = useState("");
  const [newTaskStartTime, setNewTaskStartTime] = useState("10:00");
  const [newTaskEndTime, setNewTaskEndTime] = useState("11:30");
  const [newTaskType, setNewTaskType] = useState<"visit" | "event" | "maintenance" | "demo">("visit");

  // Edit profile form state
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileRegion, setProfileRegion] = useState("");
  const [profileJobTitle, setProfileJobTitle] = useState("");
  const [profileNotes, setProfileNotes] = useState("");

  useEffect(() => {
    if (!engineerIdParam) {
      return;
    }
    let active = true;
    adminUsersService
      .profile(engineerIdParam, { week: weekDays[0]?.iso })
      .then((res) => {
        if (!active) return;
        const raw = (res?.data ?? res ?? {}) as Record<string, unknown>;
        const userObj = ((raw.user as Record<string, unknown>) ?? raw) as Record<
          string,
          unknown
        >;
        const mappedEng: Engineer = {
          ...mapEngineerFromApi(userObj, 0),
          registeredDate: formatShortDate(userObj.created_at),
          lastActive: formatShortDate(userObj.last_active_at),
        };
        setCurrentEngineer(mappedEng);
        setProfileName(mappedEng.name);
        setProfilePhone(mappedEng.phone);
        setProfileEmail(mappedEng.email);
        setProfileRegion(mappedEng.region);
        setProfileJobTitle(mappedEng.jobTitle);
        setProfileNotes(mappedEng.notes || "");

        const weeklyPlanObj = (raw.weekly_plan ?? null) as Record<string, unknown> | null;
        const rawUnifiedItems = Array.isArray(weeklyPlanObj?.items)
          ? (weeklyPlanObj?.items as unknown[])
          : [];
        const rawTasks =
          rawUnifiedItems.length > 0
            ? rawUnifiedItems
            : Array.isArray(weeklyPlanObj?.tasks)
              ? (weeklyPlanObj?.tasks as unknown[])
              : Array.isArray(raw.tasks)
                ? raw.tasks
                : [];
        setTasks(
          rawTasks.map((t) => {
            const obj = t as Record<string, unknown>;
            const itemType = String(obj.item_type ?? obj.type ?? "task").toLowerCase();
            const isEvent =
              itemType === "conference" ||
              itemType === "event" ||
              Boolean(obj.conference_id || obj.conference_name);
            const isDemo = itemType === "demo";
            const roleVal = String(
              obj.created_by_role ??
                obj.creator_role ??
                obj.assigned_by_role ??
                ""
            )
              .trim()
              .toLowerCase();
            const isAdminTask =
              roleVal === "admin" ||
              Boolean(obj.is_admin_task ?? obj.assigned_by_admin) ||
              (obj.created_by_id != null &&
                obj.engineer_id != null &&
                Number(obj.created_by_id) !== Number(obj.engineer_id));
            const dateStr = String(obj.date ?? obj.start_date ?? obj.task_date ?? "").slice(0, 10);
            const d = new Date(`${dateStr}T00:00:00`);
            const startTime = String(obj.start_time ?? "09:00").slice(0, 5);
            const endTime = String(obj.end_time ?? (isEvent ? "17:00" : "10:30")).slice(0, 5);
            const [sH, sM] = startTime.split(":").map((n) => parseInt(n, 10) || 0);
            const [eH, eM] = endTime.split(":").map((n) => parseInt(n, 10) || 0);
            return {
              id: String(obj.id ?? obj.source_id ?? ""),
              engineerId: mappedEng.id,
              dayIndex: isNaN(d.getDay()) ? 0 : d.getDay(),
              dateStr,
              startTime,
              endTime,
              startHour: sH || 9,
              startMinute: sM || 0,
              endHour: eH || (isEvent ? 17 : 10),
              endMinute: eM || (isEvent ? 0 : 30),
              title: String(obj.title ?? obj.note ?? obj.name ?? (isDemo ? "Product Demo" : "Scheduled Task")),
              subtitle: String(
                obj.location ??
                  obj.center_name ??
                  obj.conference_name ??
                  mappedEng.region
              ),
              type: isEvent ? "event" : isDemo ? "demo" : "visit",
              badgeText: isEvent ? "Event" : isDemo ? "Demo" : undefined,
              badgeType: isEvent ? "blue" : isDemo ? "green" : undefined,
              theme: isEvent
                ? "event"
                : isDemo
                  ? "demo"
                  : isAdminTask
                    ? "admin"
                    : "engineer",
              priority: (() => {
                const p = String(obj.priority_label ?? obj.priority ?? "Normal")
                  .trim()
                  .toLowerCase();
                if (p === "urgent") return "Urgent" as const;
                if (p === "high") return "High" as const;
                if (p === "low") return "Low" as const;
                return "Normal" as const;
              })(),
              completed: String(obj.status ?? "").toLowerCase() === "completed",
            };
          })
        );

        const rawVisits = Array.isArray(raw.visits) ? raw.visits : [];
        setVisits(
          rawVisits.map((v) => {
            const obj = v as Record<string, unknown>;
            const typeLabel = String(obj.type_label ?? "First Time");
            const mappedType =
              typeLabel === "Follow Up"
                ? "Follow-up"
                : typeLabel === "Presentation"
                  ? "Presentation Demo"
                  : typeLabel;
            return {
              id: String(obj.id ?? ""),
              engineerId: mappedEng.id,
              date: formatShortDate(obj.visit_date),
              center: String(obj.center_name ?? ""),
              location: mappedEng.region,
              doctor: "",
              device: String(obj.product_name ?? ""),
              visitType: mappedType as EngineerVisit["visitType"],
              status: "Completed",
              notes: String(obj.notes ?? ""),
            };
          })
        );

        const rawTrips = Array.isArray(raw.trips) ? raw.trips : [];
        setTrips(
          rawTrips.map((tr) => {
            const obj = tr as Record<string, unknown>;
            const legs = Array.isArray(obj.legs) ? obj.legs : [];
            return {
              id: String(obj.id ?? ""),
              engineerId: mappedEng.id,
              date: formatShortDate(obj.trip_date),
              stops: legs.map((l) => {
                const leg = l as Record<string, unknown>;
                return {
                  location: String(leg.location ?? ""),
                  costFromPrev: Number(leg.cost_from_prev ?? 0),
                };
              }),
              otherExpenses: Number(obj.other_expenses ?? 0),
              totalCost: Number(obj.total ?? 0),
              notes: String(obj.notes ?? ""),
              status: "Pending Approval",
            };
          })
        );
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError
            ? err.message
            : "Failed to load engineer profile."
        );
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [engineerIdParam, weekDays]);

  // Toggle engineer active/inactive status
  const handleToggleStatus = async () => {
    if (!currentEngineer) return;
    const isActive = currentEngineer.status === "Active";
    try {
      if (isActive) {
        await adminUsersService.deactivate(currentEngineer.id);
      } else {
        await adminUsersService.activate(currentEngineer.id);
      }
      const nextStatus = isActive ? "Inactive" : "Active";
      setCurrentEngineer({ ...currentEngineer, status: nextStatus });
      emitToast("success", `Account ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update account status."
      );
    }
  };

  // Save profile updates
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEngineer) return;
    const regionId = resolveLookupId(
      lookups?.regions as Array<Record<string, unknown>> | undefined,
      profileRegion,
      0
    );
    try {
      await adminUsersService.update(currentEngineer.id, {
        name: profileName,
        phone: profilePhone,
        email: profileEmail,
        job_title: profileJobTitle,
        notes: profileNotes,
        ...(regionId > 0 ? { region_id: regionId } : {}),
      });
      setCurrentEngineer({
        ...currentEngineer,
        name: profileName,
        phone: profilePhone,
        email: profileEmail,
        region: profileRegion,
        jobTitle: profileJobTitle,
        notes: profileNotes,
      });
      setIsEditProfileOpen(false);
      emitToast("success", "Profile updated.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update profile."
      );
    }
  };

  // Add new task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEngineer) return;
    const [startH, startM] = newTaskStartTime.split(":").map(Number);
    const [endH, endM] = newTaskEndTime.split(":").map(Number);

    const themeMap: Record<string, "admin" | "engineer" | "demo" | "event"> = {
      visit: "admin",
      event: "event",
      maintenance: "admin",
      demo: "demo",
    };

    const chosenDay = weekDays.find((d) => d.dayIndex === Number(newTaskDay));
    const dateStr = chosenDay?.iso ?? toLocalIsoDate(new Date());
    try {
      const res = await tasksService.create({
        engineer_id: Number(currentEngineer.id) || currentEngineer.id,
        note: newTaskTitle || "Scheduled Task",
        center_text: newTaskSubtitle,
        task_date: dateStr,
        start_time: newTaskStartTime,
        end_time: newTaskEndTime,
        priority: "normal",
      });

      const newTaskItem: ScheduleTask = {
        id: String(res.data?.id ?? ""),
        engineerId: currentEngineer.id,
        dayIndex: Number(newTaskDay),
        dateStr,
        startTime: newTaskStartTime,
        endTime: newTaskEndTime,
        startHour: startH,
        startMinute: startM,
        endHour: endH,
        endMinute: endM,
        title: newTaskTitle || "Scheduled Task",
        subtitle:
          newTaskSubtitle ||
          `${currentEngineer.region} · ${currentEngineer.name.split(" ")[0]}`,
        type: newTaskType,
        theme: themeMap[newTaskType] || "admin",
        badgeText: newTaskType === "event" ? "Event" : undefined,
        badgeType: newTaskType === "event" ? "blue" : undefined,
        completed: false,
      };

      setTasks((prev) => [...prev, newTaskItem]);
      setIsAddTaskOpen(false);
      setNewTaskTitle("");
      setNewTaskSubtitle("");
      emitToast("success", "Task added.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to create task."
      );
    }
  };

  // Toggle task complete
  const handleToggleTaskComplete = async (taskId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    const nextCompleted = !target.completed;
    try {
      await tasksService.complete(taskId, { completed: nextCompleted });
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, completed: nextCompleted } : t))
      );
      if (selectedTask && selectedTask.id === taskId) {
        setSelectedTask((prev) => (prev ? { ...prev, completed: nextCompleted } : null));
      }
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update task."
      );
    }
  };

  // Filter tasks for current engineer
  const engineerTasks = useMemo(() => tasks, [tasks]);

  // Filter visits for current engineer
  const engineerVisits = useMemo(() => visits, [visits]);

  // Filter trips for current engineer
  const engineerTrips = useMemo(() => trips, [trips]);

  if (loadingProfile) {
    return (
      <div className={styles.container}>
        <div className="py-5 text-center text-muted">Loading engineer profile...</div>
      </div>
    );
  }

  if (!currentEngineer) {
    return (
      <div className={styles.container}>
        <div className="py-4">
          <Link href="/team" className={styles.btnBack}>
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: "11px" }} />
            <span>Back to Team</span>
          </Link>
          <div className="alert alert-warning mt-3">Engineer profile not found.</div>
        </div>
      </div>
    );
  }

  // Pack overlapping tasks into clean horizontal lanes (matching Engineer Calendar)
  const packDaySchedule = (dayTasks: ScheduleTask[]) => {
    const minHour = 8;
    const totalHours = 10;
    const maxHour = minHour + totalHours;
    const laneHeight = 62;
    const laneGap = 6;
    const padY = 6;

    const sorted = [...dayTasks].sort(
      (a, b) => a.startHour + a.startMinute / 60 - (b.startHour + b.startMinute / 60)
    );
    const laneEnds: number[] = [];
    const packed = sorted.map((task) => {
      const startDec = task.startHour + task.startMinute / 60;
      const endDec = Math.max(startDec + 0.5, task.endHour + task.endMinute / 60);
      const clampedStart = Math.max(minHour, Math.min(maxHour - 0.5, startDec));
      const clampedEnd = Math.min(maxHour, Math.max(clampedStart + 0.5, endDec));

      let laneIndex = laneEnds.findIndex((end) => end <= clampedStart + 0.01);
      if (laneIndex === -1) {
        laneIndex = laneEnds.length;
        laneEnds.push(clampedEnd);
      } else {
        laneEnds[laneIndex] = clampedEnd;
      }
      return { task, laneIndex, clampedStart, clampedEnd };
    });

    const laneCount = Math.max(1, laneEnds.length);
    const rowHeight = Math.max(
      54,
      padY * 2 + laneCount * laneHeight + (laneCount - 1) * laneGap
    );

    return { packed, rowHeight, laneHeight, laneGap, padY, minHour, totalHours };
  };

  // Get theme CSS class (Light Bootstrap subtle danger / primary / warning / success)
  const getThemeClass = (theme: string) => {
    switch (theme) {
      case "admin":
      case "rose":
        return `bg-danger-subtle text-danger-emphasis ${styles.themeAdmin}`;
      case "demo":
      case "amber":
        return `bg-warning-subtle text-warning-emphasis ${styles.themeDemo}`;
      case "event":
      case "teal":
        return `bg-success-subtle text-success-emphasis ${styles.themeEvent}`;
      case "engineer":
      default:
        return `bg-primary-subtle text-primary-emphasis ${styles.themeEngineer}`;
    }
  };

  const getPriorityLineClass = (priority?: ScheduleTask["priority"]) => {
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
      {/* ================= PAGE HEADER ================= */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>{currentEngineer.name}</h1>
          <p className={styles.pageSubtitle}>
            Everything about {currentEngineer.name} — weekly plan, visits and transportation.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link href="/team" className={styles.btnBack}>
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: "11px" }} />
            <span>Back to Team</span>
          </Link>

          <button
            type="button"
            className={currentEngineer.status === "Active" ? styles.btnDeactivate : styles.btnActivate}
            onClick={handleToggleStatus}
          >
            <FontAwesomeIcon icon={faXmark} />
            <span>{currentEngineer.status === "Active" ? "Deactivate" : "Activate"}</span>
          </button>

          <button
            type="button"
            className={styles.btnEdit}
            onClick={() => {
              setProfileName(currentEngineer.name);
              setProfilePhone(currentEngineer.phone);
              setProfileEmail(currentEngineer.email);
              setProfileRegion(currentEngineer.region);
              setProfileJobTitle(currentEngineer.jobTitle);
              setProfileNotes(currentEngineer.notes || "");
              setIsEditProfileOpen(true);
            }}
          >
            <FontAwesomeIcon icon={faPen} style={{ fontSize: "12px" }} />
            <span>Edit Profile</span>
          </button>
        </div>
      </div>

      {/* ================= ENGINEER PROFILE CARD ================= */}
      <div className={styles.profileCard}>
        <div
          className={styles.avatarLarge}
          style={{ backgroundColor: currentEngineer.avatarBg }}
        >
          {currentEngineer.initials}
        </div>

        <div className={styles.profileDetails}>
          <div className={styles.nameRow}>
            <span className={styles.engineerName}>{currentEngineer.name}</span>
            <span
              className={`${styles.statusBadge} ${
                currentEngineer.status === "Active" ? styles.statusActive : styles.statusInactive
              }`}
            >
              <span className={styles.statusDot}></span>
              <span>{currentEngineer.status}</span>
            </span>
          </div>

          <div className={styles.roleText}>
            {currentEngineer.jobTitle} · {currentEngineer.region}
          </div>

          <div className={styles.metaRow}>
            <span className={styles.metaItem}>
              <FontAwesomeIcon icon={faEnvelope} className={styles.metaIcon} />
              <span>{currentEngineer.email}</span>
            </span>

            <span className={styles.metaItem}>
              <FontAwesomeIcon icon={faPhone} className={styles.metaIcon} />
              <span>{currentEngineer.phone}</span>
            </span>

            <span className={styles.metaItem}>
              <FontAwesomeIcon icon={faCalendarDays} className={styles.metaIcon} />
              <span>
                Registered <span className={styles.metaBold}>{currentEngineer.registeredDate || "—"}</span>
              </span>
            </span>

            <span className={styles.metaItem}>
              <FontAwesomeIcon icon={faHeartPulse} className={styles.metaIcon} />
              <span>
                Last active <span className={styles.metaBold}>{currentEngineer.lastActive || "—"}</span>
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* ================= TABS ================= */}
      <div className={styles.tabsContainer}>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "weekly" ? styles.tabActive : ""}`}
          onClick={() => setActiveTab("weekly")}
        >
          Weekly Plan
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "visits" ? styles.tabActive : ""}`}
          onClick={() => setActiveTab("visits")}
        >
          Visits
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === "transportation" ? styles.tabActive : ""}`}
          onClick={() => setActiveTab("transportation")}
        >
          Transportation
        </button>
      </div>

      {/* ================= TAB 1: WEEKLY PLAN ================= */}
      {activeTab === "weekly" && (
        <div className={styles.calendarCard}>
          {/* Calendar Toolbar */}
          <div className={styles.calendarToolbar}>
            <div className={styles.navControls}>
              <button
                type="button"
                className={styles.navArrowBtn}
                title="Previous week"
                onClick={() => setWeekOffset((w) => w - 1)}
              >
                <FontAwesomeIcon icon={faChevronLeft} />
              </button>
              <span className={styles.dateRangeText}>{weekRangeText}</span>
              <button
                type="button"
                className={styles.navArrowBtn}
                title="Next week"
                onClick={() => setWeekOffset((w) => w + 1)}
              >
                <FontAwesomeIcon icon={faChevronRight} />
              </button>
              <button
                type="button"
                className={styles.todayBtn}
                onClick={() => setWeekOffset(0)}
              >
                Today
              </button>
            </div>

            <div className={styles.viewControls}>
              <div className={styles.segmentedControl}>
                <button
                  type="button"
                  className={`${styles.segmentBtn} ${activeView === "week" ? styles.segmentActive : ""}`}
                  onClick={() => setActiveView("week")}
                >
                  Week
                </button>
                <button
                  type="button"
                  className={`${styles.segmentBtn} ${activeView === "day" ? styles.segmentActive : ""}`}
                  onClick={() => setActiveView("day")}
                >
                  Day
                </button>
                <button
                  type="button"
                  className={`${styles.segmentBtn} ${activeView === "month" ? styles.segmentActive : ""}`}
                  onClick={() => setActiveView("month")}
                >
                  Month
                </button>
              </div>

              <button
                type="button"
                className={styles.addTaskBtn}
                onClick={() => setIsAddTaskOpen(true)}
              >
                <FontAwesomeIcon icon={faPlus} />
                <span>Add Task</span>
              </button>
            </div>
          </div>

          {/* Schedule Grid Area */}
          <div className={styles.gridWrapper}>
            <div className={styles.scheduleGrid}>
              {/* Top Time Headers */}
              <div className={styles.timeHeaderRow}>
                <div className={styles.dayHeaderCell}></div>
                <div className={styles.timeColumnsContainer}>
                  {TIME_HOURS.map((t) => (
                    <div key={t.hour} className={styles.timeColHeader}>
                      {t.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Day Rows */}
              {weekDays.map((day) => {
                const dayTasks = engineerTasks.filter(
                  (task) => task.dateStr.slice(0, 10) === day.iso
                );
                const {
                  packed,
                  rowHeight,
                  laneHeight,
                  laneGap,
                  padY,
                  minHour,
                  totalHours,
                } = packDaySchedule(dayTasks);

                return (
                  <div
                    key={day.name}
                    className={styles.dayRow}
                    style={{ minHeight: `${rowHeight}px` }}
                  >
                    {/* Day Column Cell */}
                    <div className={`${styles.dayCell} ${day.isToday ? styles.dayCellToday : ""}`}>
                      <span className={styles.dayName}>{day.name}</span>
                      <span className={styles.dayNumber}>{day.dateNum}</span>
                      {day.isToday && <span className={styles.todayBadge}>Today</span>}
                    </div>

                    {/* Hour slots & task cards container */}
                    <div className={styles.daySlotsContainer}>
                      {TIME_HOURS.map((t) => (
                        <div key={t.hour} className={styles.hourSlot}></div>
                      ))}

                      {/* Render day's tasks */}
                      {packed.map(({ task, laneIndex, clampedStart, clampedEnd }) => {
                        const leftPercent = ((clampedStart - minHour) / totalHours) * 100;
                        const widthPercent = ((clampedEnd - clampedStart) / totalHours) * 100;
                        const safeLeft = Math.min(leftPercent, 100 - Math.max(widthPercent, 10));
                        const topPx = padY + laneIndex * (laneHeight + laneGap);
                        const stylePos: React.CSSProperties = {
                          left: `calc(${safeLeft}% + 2px)`,
                          width: `calc(${widthPercent}% - 4px)`,
                          top: `${topPx}px`,
                          height: `${laneHeight}px`,
                        };
                        const themeClass = getThemeClass(task.theme);

                        return (
                          <div
                            key={task.id}
                            className={`${styles.taskCard} ${themeClass} ${getPriorityLineClass(task.priority)}`}
                            style={stylePos}
                            onClick={() => setSelectedTask(task)}
                            title={`${task.title} (${task.startTime} - ${task.endTime})`}
                          >
                            <div className={styles.taskTop}>
                              <div className={styles.taskTimeGroup}>
                                <span className={styles.taskTime}>
                                  {task.startTime} – {task.endTime}
                                </span>
                                <span className={styles.taskDot}></span>
                                {task.badgeText && (
                                  <span className={styles.badgePill}>{task.badgeText}</span>
                                )}
                              </div>

                              {task.completed ? (
                                <div
                                  className={styles.checkBadge}
                                  title="Completed task"
                                  onClick={(e) => handleToggleTaskComplete(task.id, e)}
                                >
                                  <FontAwesomeIcon icon={faCheck} />
                                </div>
                              ) : (
                                <div
                                  className={styles.checkboxOutline}
                                  title="Mark as completed"
                                  onClick={(e) => handleToggleTaskComplete(task.id, e)}
                                ></div>
                              )}
                            </div>

                            <div className={styles.taskTitle}>{task.title}</div>
                            <div className={styles.taskSubtitle}>{task.subtitle}</div>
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
      )}

      {/* ================= TAB 2: VISITS ================= */}
      {activeTab === "visits" && (
        <div className={styles.tabContentCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Field Visits History & Upcoming</h2>
          </div>

          <div className={styles.tableWrapper}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Medical Center</th>
                  <th>Doctor</th>
                  <th>Device</th>
                  <th>Visit Type</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {engineerVisits.length > 0 ? (
                  engineerVisits.map((v) => (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 600, color: "#0f172a", whiteSpace: "nowrap" }}>
                        {v.date}
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontWeight: 600, color: "#0f172a" }}>{v.center}</span>
                          <span style={{ fontSize: "11px", color: "#64748b" }}>{v.location}</span>
                        </div>
                      </td>
                      <td style={{ color: "#334155" }}>{v.doctor}</td>
                      <td style={{ fontWeight: 500, color: "#0f172a" }}>{v.device}</td>
                      <td>
                        <span className={styles.visitTypeBadge}>{v.visitType}</span>
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "11.5px",
                            fontWeight: 700,
                            color: v.status === "Completed" ? "#059669" : "#d97706",
                          }}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td style={{ color: "#475569", maxWidth: "260px" }}>{v.notes}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: "30px", color: "#94a3b8" }}>
                      No visits recorded yet for this engineer.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= TAB 3: TRANSPORTATION ================= */}
      {activeTab === "transportation" && (
        <div className={styles.tabContentCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Transportation & Route Expense Logs</h2>
          </div>

          <div className={styles.tableWrapper}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Route Stops & Itinerary</th>
                  <th>Other Expenses</th>
                  <th>Total Cost</th>
                  <th>Status</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {engineerTrips.length > 0 ? (
                  engineerTrips.map((tr) => (
                    <tr key={tr.id}>
                      <td style={{ fontWeight: 600, color: "#0f172a", whiteSpace: "nowrap" }}>
                        {tr.date}
                      </td>
                      <td>
                        <div className={styles.tripStopsList}>
                          {tr.stops.map((stop, sIdx) => (
                            <span key={sIdx} className={styles.tripStopPill}>
                              {stop.location} {stop.costFromPrev > 0 ? `(${stop.costFromPrev} EGP)` : ""}
                              {sIdx < tr.stops.length - 1 ? " →" : ""}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ color: "#475569" }}>
                        {tr.otherExpenses > 0 ? `${tr.otherExpenses} EGP` : "—"}
                      </td>
                      <td style={{ fontWeight: 700, color: "#0f172a" }}>
                        {tr.totalCost} EGP
                      </td>
                      <td>
                        <span
                          style={{
                            fontSize: "11.5px",
                            fontWeight: 700,
                            color: tr.status === "Reimbursed" ? "#059669" : "#d97706",
                          }}
                        >
                          {tr.status}
                        </span>
                      </td>
                      <td style={{ color: "#475569", maxWidth: "280px" }}>{tr.notes}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "30px", color: "#94a3b8" }}>
                      No transportation logs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= MODAL: ADD TASK ================= */}
      {isAddTaskOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsAddTaskOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Add Schedule Task</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsAddTaskOpen(false)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleCreateTask}>
              <div className={styles.modalBody}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Day of Week</label>
                  <select
                    className={styles.formSelect}
                    value={newTaskDay}
                    onChange={(e) => setNewTaskDay(Number(e.target.value))}
                  >
                    {weekDays.map((d) => (
                      <option key={d.dayIndex} value={d.dayIndex}>
                        {d.name} ({d.dateNum} {d.monthShort})
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Task / Event Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. OCT Training — Day 2 attendance"
                    className={styles.formInput}
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Center / Location & Note</label>
                  <input
                    type="text"
                    placeholder="e.g. Dar El Oyoun · Ahmed"
                    className={styles.formInput}
                    value={newTaskSubtitle}
                    onChange={(e) => setNewTaskSubtitle(e.target.value)}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Start Time</label>
                    <input
                      type="time"
                      className={styles.formInput}
                      value={newTaskStartTime}
                      onChange={(e) => setNewTaskStartTime(e.target.value)}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>End Time</label>
                    <input
                      type="time"
                      className={styles.formInput}
                      value={newTaskEndTime}
                      onChange={(e) => setNewTaskEndTime(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Task Category</label>
                  <select
                    className={styles.formSelect}
                    value={newTaskType}
                    onChange={(e) =>
                      setNewTaskType(e.target.value as "visit" | "event" | "maintenance" | "demo")
                    }
                  >
                    <option value="visit">Client Visit (Cyan theme)</option>
                    <option value="event">Training / Event (Amber theme)</option>
                    <option value="maintenance">Maintenance & Repair (Rose theme)</option>
                    <option value="demo">Demo Presentation (Teal theme)</option>
                  </select>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.btnCancel}
                  onClick={() => setIsAddTaskOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnSubmit}>
                  Add to Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: EDIT PROFILE ================= */}
      {isEditProfileOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsEditProfileOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Edit Engineer Profile</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsEditProfileOpen(false)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile}>
              <div className={styles.modalBody}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Full Name</label>
                  <input
                    type="text"
                    required
                    className={styles.formInput}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                  />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Email</label>
                    <input
                      type="email"
                      required
                      className={styles.formInput}
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Phone</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Job Title</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      value={profileJobTitle}
                      onChange={(e) => setProfileJobTitle(e.target.value)}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Region</label>
                    <input
                      type="text"
                      list="details-regions-list"
                      className={styles.formInput}
                      value={profileRegion}
                      onChange={(e) => setProfileRegion(e.target.value)}
                    />
                    <datalist id="details-regions-list">
                      {availableRegions.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Notes</label>
                  <textarea
                    rows={3}
                    className={styles.formTextarea}
                    value={profileNotes}
                    onChange={(e) => setProfileNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.btnCancel}
                  onClick={() => setIsEditProfileOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnSubmit}>
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: TASK DETAILS ================= */}
      {selectedTask && (
        <div className={styles.modalOverlay} onClick={() => setSelectedTask(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Task Details</h3>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setSelectedTask(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className={styles.modalBody}>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                  {selectedTask.title}
                </span>
                <span style={{ fontSize: "13px", color: "#64748b" }}>
                  {selectedTask.subtitle}
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "10px",
                  background: "#f8fafc",
                  padding: "12px",
                  borderRadius: "8px",
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>TIME</div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                    {selectedTask.startTime} – {selectedTask.endTime}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>STATUS</div>
                  <div
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: selectedTask.completed ? "#059669" : "#d97706",
                    }}
                  >
                    {selectedTask.completed ? "Completed" : "In Progress / Pending"}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "6px" }}>
                <button
                  type="button"
                  style={{
                    padding: "8px 14px",
                    background: selectedTask.completed ? "#f1f5f9" : "#059669",
                    color: selectedTask.completed ? "#334155" : "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                  onClick={() => handleToggleTaskComplete(selectedTask.id)}
                >
                  <FontAwesomeIcon icon={faCheck} />
                  <span>
                    {selectedTask.completed ? "Mark as Incomplete" : "Mark as Completed"}
                  </span>
                </button>

                <button
                  type="button"
                  style={{
                    padding: "8px 14px",
                    background: "#ffffff",
                    color: "#dc2626",
                    border: "1px solid #fecaca",
                    borderRadius: "8px",
                    fontWeight: 500,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                  onClick={async () => {
                    try {
                      await tasksService.remove(selectedTask.id);
                      setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
                      setSelectedTask(null);
                      emitToast("success", "Task deleted.");
                    } catch (err) {
                      emitToast(
                        "error",
                        err instanceof ApiRequestError ? err.message : "Failed to delete task."
                      );
                    }
                  }}
                >
                  Delete Task
                </button>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.btnCancel}
                onClick={() => setSelectedTask(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EngineerDetailsPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
          Loading engineer details...
        </div>
      }
    >
      <EngineerDetailsContent />
    </Suspense>
  );
}
