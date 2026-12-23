"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import styles from "./dashboard.module.css";
import {
  ApiRequestError,
  centersService,
  dashboardService,
  demosService,
  doctorsService,
  emitToast,
  mapCenterFromApi,
  mapDemoFromApi,
  mapDoctorFromApi,
  mapOpportunityFromApi,
  mapSaleFromApi,
  mapVisitFromApi,
  opportunitiesService,
  salesService,
  visitsService,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { canShowDashboardPage } from "@/lib/permissions";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faRotateLeft } from "@fortawesome/free-solid-svg-icons";
import {
  formatCompactNum,
  PieChart,
  RevenueTrendChart,
  VerticalColumnChart,
  type ColumnDatum,
  type PieDatum,
  type TrendDatum,
} from "./_Components/AdminDashboard/DashboardCharts";

const CHART_COLORS = [
  "#059669", // crisp emerald
  "#2563eb", // crisp royal blue
  "#d97706", // crisp amber
  "#7c3aed", // crisp violet
  "#dc2626", // crisp rose red
  "#0d9488", // crisp teal
];

const MONTH_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All Months" },
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

function extractIsoDate(val: unknown): string {
  if (!val || typeof val !== "string") return "";
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function matchesMonthYear(
  isoDate: string,
  yearFilter: string,
  monthFilter: string,
): boolean {
  if (yearFilter === "all" && monthFilter === "all") return true;
  if (!isoDate || isoDate.length < 7) return false;
  if (yearFilter !== "all" && isoDate.slice(0, 4) !== yearFilter) return false;
  if (monthFilter !== "all" && isoDate.slice(5, 7) !== monthFilter)
    return false;
  return true;
}

async function fetchAllDashboardPages(
  fetcher: (query: { per_page?: number; page?: number }) => Promise<{
    data?: Array<Record<string, unknown>>;
    meta?: { last_page?: number };
  }>,
  maxPages = 5,
): Promise<Array<Record<string, unknown>>> {
  const first = await fetcher({ per_page: 100, page: 1 }).catch(() => ({
    data: [],
    meta: { last_page: 1 },
  }));
  const rows = Array.isArray(first.data) ? [...first.data] : [];
  const lastPage = Math.min(Number(first.meta?.last_page ?? 1) || 1, maxPages);
  if (lastPage <= 1) return rows;

  const restPages = Array.from({ length: lastPage - 1 }, (_, i) => i + 2);
  const restResults = await Promise.all(
    restPages.map((page) =>
      fetcher({ per_page: 100, page }).catch(() => ({ data: [] })),
    ),
  );
  for (const res of restResults) {
    if (Array.isArray(res.data)) {
      rows.push(...res.data);
    }
  }
  return rows;
}

// ===================== MAIN DASHBOARD COMPONENT =====================

export default function DashboardPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [salesViewMode, setSalesViewMode] = useState<
    "both" | "revenue" | "collected"
  >("both");
  const [hoveredFunnelIdx, setHoveredFunnelIdx] = useState<number | null>(null);

  const [rawSales, setRawSales] = useState<Array<Record<string, unknown>>>([]);
  const [rawCenters, setRawCenters] = useState<Array<Record<string, unknown>>>(
    [],
  );
  const [rawVisits, setRawVisits] = useState<Array<Record<string, unknown>>>(
    [],
  );
  const [rawDemos, setRawDemos] = useState<Array<Record<string, unknown>>>([]);
  const [rawDoctors, setRawDoctors] = useState<Array<Record<string, unknown>>>(
    [],
  );
  const [rawOpps, setRawOpps] = useState<Array<Record<string, unknown>>>([]);
  const [perfBuckets, setPerfBuckets] = useState<
    Array<Record<string, unknown>>
  >([]);

  useEffect(() => {
    if (!canShowDashboardPage(user)) {
      return;
    }
    let active = true;
    const isAdmin = user?.role === "admin";
    const loader = isAdmin
      ? dashboardService.adminDashboard({ range: "ytd" })
      : dashboardService.engineerDashboard({ scope: "me" });

    Promise.all([
      loader.catch((err) => {
        throw err;
      }),
      isAdmin
        ? dashboardService
            .salesPerformance({ granularity: "monthly" })
            .catch(() => ({ data: {} }))
        : Promise.resolve({ data: {} }),
      fetchAllDashboardPages((q) => salesService.list(q)),
      fetchAllDashboardPages((q) => centersService.list(q)),
      fetchAllDashboardPages((q) => visitsService.list(q)),
      fetchAllDashboardPages((q) => demosService.list(q)),
      fetchAllDashboardPages((q) => doctorsService.list(q)),
      fetchAllDashboardPages((q) => opportunitiesService.list(q)),
    ])
      .then(
        ([
          ,
          perfRes,
          salesRows,
          centerRows,
          visitRows,
          demoRows,
          doctorRows,
          oppRows,
        ]) => {
          if (!active) return;
          const perfData = (perfRes.data ?? {}) as Record<string, unknown>;
          setPerfBuckets(
            Array.isArray(perfData.buckets)
              ? (perfData.buckets as Array<Record<string, unknown>>)
              : [],
          );
          setRawSales(salesRows);
          setRawCenters(centerRows);
          setRawVisits(visitRows);
          setRawDemos(demoRows);
          setRawDoctors(doctorRows);
          setRawOpps(oppRows);
        },
      )
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError
            ? err.message
            : "Failed to load dashboard data.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const mappedSalesWithDates = useMemo(
    () =>
      rawSales.map((raw, idx) => ({
        isoDate: extractIsoDate(raw.sale_date ?? raw.date ?? raw.created_at),
        mapped: mapSaleFromApi(raw, idx),
      })),
    [rawSales],
  );

  const mappedCentersWithDates = useMemo(
    () =>
      rawCenters.map((raw) => ({
        isoDate: extractIsoDate(raw.created_at),
        mapped: mapCenterFromApi(raw),
      })),
    [rawCenters],
  );

  const mappedVisitsWithDates = useMemo(
    () =>
      rawVisits.map((raw, idx) => ({
        isoDate: extractIsoDate(raw.visit_date ?? raw.date ?? raw.created_at),
        mapped: mapVisitFromApi(raw, idx),
      })),
    [rawVisits],
  );

  const mappedDemosWithDates = useMemo(
    () =>
      rawDemos.map((raw) => ({
        isoDate: extractIsoDate(raw.start_date ?? raw.date ?? raw.created_at),
        mapped: mapDemoFromApi(raw),
      })),
    [rawDemos],
  );

  const mappedDoctorsWithDates = useMemo(
    () =>
      rawDoctors.map((raw) => ({
        isoDate: extractIsoDate(raw.created_at),
        mapped: mapDoctorFromApi(raw),
      })),
    [rawDoctors],
  );

  const mappedOppsWithDates = useMemo(
    () =>
      rawOpps.map((raw, idx) => ({
        isoDate: extractIsoDate(
          raw.stage_changed_at ?? raw.created_at ?? raw.next_follow_up,
        ),
        mapped: mapOpportunityFromApi(raw, idx),
      })),
    [rawOpps],
  );

  const yearOptions = useMemo(() => {
    const yearSet = new Set<string>([String(new Date().getFullYear())]);
    const collect = (iso: string) => {
      if (iso.length >= 4 && /^\d{4}/.test(iso)) {
        yearSet.add(iso.slice(0, 4));
      }
    };
    mappedSalesWithDates.forEach((x) => collect(x.isoDate));
    mappedVisitsWithDates.forEach((x) => collect(x.isoDate));
    mappedDemosWithDates.forEach((x) => collect(x.isoDate));
    mappedOppsWithDates.forEach((x) => collect(x.isoDate));
    return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
  }, [
    mappedSalesWithDates,
    mappedVisitsWithDates,
    mappedDemosWithDates,
    mappedOppsWithDates,
  ]);

  const currentPeriodLabel = useMemo(() => {
    const monthLabel =
      selectedMonth !== "all"
        ? (MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label ??
          selectedMonth)
        : null;
    if (monthLabel && selectedYear !== "all")
      return `${monthLabel} ${selectedYear}`;
    if (monthLabel) return `${monthLabel} (All Years)`;
    if (selectedYear !== "all") return `Year ${selectedYear}`;
    return "All Time";
  }, [selectedMonth, selectedYear]);

  const analytics = useMemo(() => {
    const isAllPeriod = selectedYear === "all" && selectedMonth === "all";

    const filteredSalesItems = mappedSalesWithDates.filter((item) =>
      matchesMonthYear(item.isoDate, selectedYear, selectedMonth),
    );
    const filteredVisitsItems = mappedVisitsWithDates.filter((item) =>
      matchesMonthYear(item.isoDate, selectedYear, selectedMonth),
    );
    const filteredDemosItems = mappedDemosWithDates.filter((item) =>
      matchesMonthYear(item.isoDate, selectedYear, selectedMonth),
    );
    const filteredOppsItems = mappedOppsWithDates.filter((item) =>
      matchesMonthYear(item.isoDate, selectedYear, selectedMonth),
    );

    const sales = filteredSalesItems.map((x) => x.mapped);
    const visits = filteredVisitsItems.map((x) => x.mapped);
    const demos = filteredDemosItems.map((x) => x.mapped);
    const opps = filteredOppsItems.map((x) => x.mapped);

    const activeCenterNames = new Set<string>();
    visits.forEach((v) => v.center && activeCenterNames.add(v.center));
    sales.forEach((s) => s.center && activeCenterNames.add(s.center));
    demos.forEach((d) => d.center && activeCenterNames.add(d.center));

    const centers = isAllPeriod
      ? mappedCentersWithDates.map((x) => x.mapped)
      : mappedCentersWithDates
          .filter(
            (x) =>
              activeCenterNames.has(x.mapped.name) ||
              matchesMonthYear(x.isoDate, selectedYear, selectedMonth),
          )
          .map((x) => x.mapped);

    // 1. Revenue & Collection Trend
    let trendData: TrendDatum[] = [];
    if (selectedMonth !== "all") {
      const byDay = new Map<
        string,
        { label: string; revenue: number; collected: number }
      >();
      filteredSalesItems.forEach(({ isoDate, mapped }) => {
        const key = isoDate || "Unknown";
        const dt = isoDate ? new Date(`${isoDate}T00:00:00`) : null;
        const label =
          dt && !isNaN(dt.getTime())
            ? dt.toLocaleDateString("en-US", { month: "short", day: "numeric" })
            : mapped.date || key;
        const cur = byDay.get(key) ?? { label, revenue: 0, collected: 0 };
        cur.revenue += mapped.amount;
        cur.collected += mapped.collectedAmount;
        byDay.set(key, cur);
      });
      trendData = Array.from(byDay.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => v);
    } else if (
      filteredSalesItems.length > 0 ||
      (isAllPeriod && perfBuckets.length > 0)
    ) {
      const targetYear =
        selectedYear !== "all"
          ? selectedYear
          : (() => {
              const years = filteredSalesItems
                .map((x) =>
                  x.isoDate.length >= 4 ? x.isoDate.slice(0, 4) : "",
                )
                .filter(Boolean)
                .sort();
              return (
                years[years.length - 1] ?? String(new Date().getFullYear())
              );
            })();

      const byMonth = new Map<string, { revenue: number; collected: number }>();
      for (let m = 1; m <= 12; m++) {
        byMonth.set(`${targetYear}-${String(m).padStart(2, "0")}`, {
          revenue: 0,
          collected: 0,
        });
      }

      if (filteredSalesItems.length > 0) {
        filteredSalesItems.forEach(({ isoDate, mapped }) => {
          const key = isoDate ? isoDate.slice(0, 7) : "";
          if (!key) return;
          const cur = byMonth.get(key) ?? { revenue: 0, collected: 0 };
          cur.revenue += mapped.amount;
          cur.collected += mapped.collectedAmount;
          byMonth.set(key, cur);
        });
      } else {
        perfBuckets.forEach((b) => {
          const key = String(b.label ?? b.month ?? b.period ?? "").slice(0, 7);
          if (!/^\d{4}-\d{2}$/.test(key)) return;
          byMonth.set(key, {
            revenue: Number(b.revenue ?? b.total ?? 0),
            collected: Number(b.collected ?? b.paid ?? 0),
          });
        });
      }

      trendData = Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, val]) => ({
          label: key,
          revenue: val.revenue,
          collected: val.collected,
        }));
    }

    // 2. Sales Totals
    const totalRevenue = sales.reduce((sum, s) => sum + s.amount, 0);
    const totalCollected = sales.reduce((sum, s) => sum + s.collectedAmount, 0);

    // 3. Visit Types Columns
    const visitCounts = new Map<string, number>();
    visits.forEach((v) =>
      visitCounts.set(v.visitType, (visitCounts.get(v.visitType) ?? 0) + 1),
    );
    const totalVisits = visits.length;
    const visitTypeColumns: ColumnDatum[] = Array.from(visitCounts.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([type, count], idx) => {
        const pct =
          totalVisits > 0 ? Math.round((count / totalVisits) * 100) : 0;
        return {
          key: `vt-${type}`,
          label: type,
          value: count,
          topLabel: `${count} (${pct}%)`,
          color: CHART_COLORS[idx % CHART_COLORS.length],
          tooltipTitle: type,
          tooltipLines: [
            {
              text: `● ${count} visit${count === 1 ? "" : "s"} (${pct}%)`,
              color: "#c4b5fd",
            },
          ],
        };
      });

    // 4. Demo Outcomes & Status Breakdown
    const demoStatusMeta: Array<{
      key: "Scheduled" | "Completed" | "Busy" | "Cancelled";
      label: string;
      color: string;
    }> = [
      { key: "Scheduled", label: "Scheduled", color: "#2563eb" },
      { key: "Completed", label: "Completed", color: "#059669" },
      { key: "Busy", label: "Postponed", color: "#d97706" },
      { key: "Cancelled", label: "Cancelled", color: "#dc2626" },
    ];
    const totalDemos = demos.length;
    const completedDemosCount = demos.filter(
      (d) => d.status === "Completed",
    ).length;
    const demoCompletionRatePct =
      totalDemos > 0 ? Math.round((completedDemosCount / totalDemos) * 100) : 0;

    const demoStatusPieData: PieDatum[] = demoStatusMeta.map((st) => ({
      key: `demo-st-${st.key}`,
      label: st.label,
      value: demos.filter((d) => d.status === st.key).length,
      color: st.color,
    }));

    // 5. Sales Funnel Stages
    const stagesMeta: Array<{
      key: "interest" | "consideration" | "intent" | "purchase" | "fails";
      name: string;
      color: string;
    }> = [
      { key: "interest", name: "Interest", color: "#7c3aed" },
      { key: "consideration", name: "Consideration", color: "#2563eb" },
      { key: "intent", name: "Intent", color: "#d97706" },
      { key: "purchase", name: "Purchase", color: "#059669" },
      { key: "fails", name: "Lost / Fails", color: "#dc2626" },
    ];
    const totalOpps = opps.length || 1;
    const funnelStages = stagesMeta.map((st) => {
      const items = opps.filter((o) => o.stage === st.key);
      const valSum = items.reduce((sum, o) => {
        const n =
          Number(
            (o.totalAmount ?? o.dealValue ?? "").replace(/[^0-9.]/g, ""),
          ) || 0;
        return sum + n;
      }, 0);
      const rate = `${Math.round((items.length / totalOpps) * 100)}%`;
      const valueText =
        valSum > 0
          ? `EGP ${formatCompactNum(valSum)}`
          : `${items.length} opp${items.length === 1 ? "" : "s"}`;
      return {
        ...st,
        count: items.length,
        rate,
        valueText,
      };
    });
    const funnelColumns: ColumnDatum[] = funnelStages.map((st) => ({
      key: `fun-${st.key}`,
      label: st.name,
      value: st.count,
      topLabel: `${st.count} (${st.rate})`,
      color: st.color,
      tooltipTitle: st.name,
      tooltipLines: [
        {
          text: `● ${st.count} opportunit${st.count === 1 ? "y" : "ies"} (${st.rate})`,
          color: "#e2e8f0",
        },
        { text: `● Value: ${st.valueText}`, color: "#34d399" },
      ],
    }));

    // Summary Stats
    const installedDevicesCount = centers.reduce(
      (sum, c) => sum + c.devicesCount,
      0,
    );
    const governoratesCount = new Set(
      centers.map((c) => c.governorate).filter(Boolean),
    ).size;

    const filteredDoctors = isAllPeriod
      ? mappedDoctorsWithDates.map((x) => x.mapped)
      : mappedDoctorsWithDates
          .filter((x) => {
            const matchesDate = matchesMonthYear(
              x.isoDate,
              selectedYear,
              selectedMonth,
            );
            const worksAtActiveCenter = x.mapped.workplaces.some((wp) =>
              activeCenterNames.has(wp.name),
            );
            return matchesDate || worksAtActiveCenter;
          })
          .map((x) => x.mapped);
    const doctorsCount = filteredDoctors.length;
    const doctorSpecializationsCount = new Set(
      filteredDoctors.map((d) => d.specialization).filter(Boolean),
    ).size;
    const doctorGovernoratesCount = new Set(
      filteredDoctors.map((d) => d.governorate).filter(Boolean),
    ).size;

    const coverageColumns: ColumnDatum[] = [
      {
        key: "cov-centers",
        label: "Centers",
        value: centers.length,
        topLabel: `${centers.length}`,
        color: "#059669",
        tooltipTitle: "Centers Covered",
        tooltipLines: [
          {
            text: `● ${centers.length} center${centers.length === 1 ? "" : "s"}`,
            color: "#6ee7b7",
          },
          {
            text: `${installedDevicesCount} installed devices`,
            color: "#cbd5e1",
          },
          {
            text: `${governoratesCount} governorate${governoratesCount === 1 ? "" : "s"}`,
            color: "#cbd5e1",
          },
        ],
      },
      {
        key: "cov-doctors",
        label: "Doctors",
        value: doctorsCount,
        topLabel: `${doctorsCount}`,
        color: "#2563eb",
        tooltipTitle: "Doctors Covered",
        tooltipLines: [
          {
            text: `● ${doctorsCount} doctor${doctorsCount === 1 ? "" : "s"}`,
            color: "#93c5fd",
          },
          {
            text: `${doctorSpecializationsCount} specialization${doctorSpecializationsCount === 1 ? "" : "s"}`,
            color: "#cbd5e1",
          },
          {
            text: `${doctorGovernoratesCount} governorate${doctorGovernoratesCount === 1 ? "" : "s"}`,
            color: "#cbd5e1",
          },
        ],
      },
    ];

    return {
      kpis: {
        totalRevenue,
        totalCollected,
        totalDemos,
        demoCompletionRatePct,
        installedDevicesCount,
        governoratesCount,
      },
      trendData,
      coverageColumns,
      visitTypeColumns,
      demoStatusPieData,
      funnelStages,
      funnelColumns,
    };
  }, [
    mappedSalesWithDates,
    mappedCentersWithDates,
    mappedVisitsWithDates,
    mappedDemosWithDates,
    mappedDoctorsWithDates,
    mappedOppsWithDates,
    perfBuckets,
    selectedYear,
    selectedMonth,
  ]);

  const { kpis } = analytics;

  return (
    <div className={styles.container}>
      {/* ================= HEADER ================= */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Dashboard</h1>
          {loading && (
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 500 }}>
              Loading data...
            </span>
          )}
        </div>
        <div className={styles.headerActions}>
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              aria-label="Filter dashboard by month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              aria-label="Filter dashboard by year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              <option value="all">All Years</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {(selectedMonth !== "all" || selectedYear !== "all") && (
            <button
              type="button"
              className={styles.resetFilterBtn}
              onClick={() => {
                setSelectedMonth("all");
                setSelectedYear("all");
              }}
              title="Reset date filter"
            >
              <FontAwesomeIcon icon={faRotateLeft} />
              <span>Reset</span>
            </button>
          )}

         
       
        </div>
      </div>

      {/* ================= ROW 1: REVENUE TREND + CENTERS & DOCTORS BAR CHART ================= */}
      <div className={styles.chartsRow2}>
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>
                <span
                  className={styles.sectionAccentDot}
                  style={{
                    backgroundColor: "#059669",
                    display: "inline-block",
                    marginRight: 8,
                    verticalAlign: "middle",
                  }}
                />
                Revenue &amp; Cash Collection Trend
              </h3>
              <p className={styles.chartSubtitle}>
                {selectedMonth !== "all"
                  ? "Daily contracted deal value vs collected cash (EGP)"
                  : "Monthly progression of contracted deal value vs collected cash (EGP)"}
              </p>
            </div>
            <div className={styles.chartControls}>
              <button
                type="button"
                className={`${styles.toggleBtn} ${salesViewMode === "both" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("both")}
              >
                Both
              </button>
              <button
                type="button"
                className={`${styles.toggleBtn} ${salesViewMode === "revenue" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("revenue")}
              >
                Revenue
              </button>
              <button
                type="button"
                className={`${styles.toggleBtn} ${salesViewMode === "collected" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("collected")}
              >
                Collected
              </button>
            </div>
          </div>
          <div className={styles.chartCardBody}>
            <RevenueTrendChart
              data={analytics.trendData}
              viewMode={salesViewMode}
              onViewModeChange={setSalesViewMode}
              totalRevenue={kpis.totalRevenue}
              totalCollected={kpis.totalCollected}
              emptyText={`No sales trend data recorded in ${currentPeriodLabel}.`}
            />
          </div>
        </div>

        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>
                <span
                  className={styles.sectionAccentDot}
                  style={{
                    backgroundColor: "#2563eb",
                    display: "inline-block",
                    marginRight: 8,
                    verticalAlign: "middle",
                  }}
                />
                Centers &amp; Doctors Coverage
              </h3>
              <p className={styles.chartSubtitle}>
                {kpis.installedDevicesCount} devices across{" "}
                {kpis.governoratesCount} governorate
                {kpis.governoratesCount === 1 ? "" : "s"}
              </p>
            </div>
            <Link href="/centers" className={styles.viewPageLink}>
              Centers →
            </Link>
          </div>
          <div className={styles.chartCardBody}>
            <VerticalColumnChart
              data={analytics.coverageColumns}
              emptyText={`No coverage data recorded in ${currentPeriodLabel}.`}
              heightClass="colChartWrapper"
              viewBoxW={360}
              viewBoxH={225}
              labelMaxLen={12}
            />
          </div>
        </div>
      </div>

      {/* ================= ROW 2: VISITS & DEMOS SIDE BY SIDE ================= */}
      <div className={styles.chartsRowEqual}>
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>
                <span
                  className={styles.sectionAccentDot}
                  style={{
                    backgroundColor: "#7c3aed",
                    display: "inline-block",
                    marginRight: 8,
                    verticalAlign: "middle",
                  }}
                />
                Visits by Type
              </h3>
              <p className={styles.chartSubtitle}>
                Field visits across maintenance, demos, follow-ups &amp;
                collection
              </p>
            </div>
            <Link href="/visits" className={styles.viewPageLink}>
              All Visits →
            </Link>
          </div>
          <div className={styles.chartCardBody}>
            <VerticalColumnChart
              data={analytics.visitTypeColumns}
              emptyText={`No visits recorded in ${currentPeriodLabel}.`}
              heightClass="colChartWrapper"
              viewBoxW={520}
              viewBoxH={215}
              labelMaxLen={12}
            />
          </div>
        </div>

        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>
                <span
                  className={styles.sectionAccentDot}
                  style={{
                    backgroundColor: "#d97706",
                    display: "inline-block",
                    marginRight: 8,
                    verticalAlign: "middle",
                  }}
                />
                Demo Outcomes &amp; Status
              </h3>
              <p className={styles.chartSubtitle}>
                {kpis.demoCompletionRatePct}% completion rate across{" "}
                {kpis.totalDemos} demo{kpis.totalDemos === 1 ? "" : "s"}
              </p>
            </div>
            <Link href="/calendar" className={styles.viewPageLink}>
              Schedule →
            </Link>
          </div>
          <div className={styles.chartCardBody}>
            <PieChart
              data={analytics.demoStatusPieData}
              emptyText={`No demos recorded in ${currentPeriodLabel}.`}
            />
          </div>
        </div>
      </div>

      {/* ================= ROW 3: FULL-WIDTH SALES PIPELINE ================= */}
      <div className={styles.chartCard}>
        <div className={styles.chartCardHeader}>
          <div className={styles.chartTitleBlock}>
            <h3 className={styles.chartTitle}>
              <span
                className={styles.sectionAccentDot}
                style={{
                  backgroundColor: "#2563eb",
                  display: "inline-block",
                  marginRight: 8,
                  verticalAlign: "middle",
                }}
              />
              Sales Pipeline &amp; Funnel Conversion
            </h3>
            <p className={styles.chartSubtitle}>
              Opportunity volume &amp; value across every stage including lost
              deals
            </p>
          </div>
          <Link href="/funnel" className={styles.viewPageLink}>
            Open Funnel →
          </Link>
        </div>
        <div className={styles.chartCardBody}>
          <VerticalColumnChart
            data={analytics.funnelColumns}
            emptyText={`No opportunities recorded in ${currentPeriodLabel}.`}
            heightClass="colChartWrapper"
            viewBoxW={720}
            viewBoxH={205}
            labelMaxLen={14}
            activeIndex={hoveredFunnelIdx}
            onHoverIndex={setHoveredFunnelIdx}
          />
          <div className={styles.stageMetaGrid}>
            {analytics.funnelStages.map((stage, idx) => (
              <div
                key={`meta-${stage.key}`}
                className={`${styles.stageMetaCard} ${hoveredFunnelIdx === idx ? styles.stageMetaCardActive : ""}`}
                style={{ borderLeftColor: stage.color }}
                onMouseEnter={() => setHoveredFunnelIdx(idx)}
                onMouseLeave={() => setHoveredFunnelIdx(null)}
              >
                <div className={styles.stageMetaTop}>
                  <span>{stage.name}</span>
                  <span style={{ color: stage.color }}>{stage.rate}</span>
                </div>
                <div className={styles.stageMetaValue}>{stage.valueText}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
