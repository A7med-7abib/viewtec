"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import styles from "./dashboard.module.css";
import { ApiRequestError, dashboardService, emitToast } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faSackDollar,
  faWrench,
  faHospital,
  faChartLine,
  faCalendarDays,
  faArrowRight,
  faMoneyBill,
} from "@fortawesome/free-solid-svg-icons";

// ===================== DATA TYPES =====================

interface MonthlySalesDatum {
  month: string;
  revenue: number;
  collected: number;
}

interface SalesCategoryDatum {
  name: string;
  amount: number;
  percentage: number;
  color: string;
  sub: string;
}

interface CenterChartDatum {
  name: string;
  devices: number;
  visits: number;
  doctors: number;
  salesK: number;
  gov: string;
}

interface VisitTypeDatum {
  type: string;
  count: number;
  color: string;
  pct: number;
}

interface EngineerVisitDatum {
  name: string;
  visits: number;
  dealsK: number;
  color: string;
}

interface FunnelStageDatum {
  name: string;
  count: number;
  rate: string;
  color: string;
  valueText: string;
}

interface PaymentMethodDatum {
  method: string;
  count: number;
  amount: number;
  color: string;
}

// Sparkline helper component
function MiniSparkline({
  points,
  color,
  width = 80,
  height = 34,
}: {
  points: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;

  const pts = points
    .map((val, idx) => {
      const x = (idx / (points.length - 1)) * (width - 4) + 2;
      const y = height - 4 - ((val - min) / range) * (height - 8);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} className={styles.kpiSparkline}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
      {points.length > 0 && (
        <circle
          cx={(width - 4) + 2}
          cy={height - 4 - ((points[points.length - 1] - min) / range) * (height - 8)}
          r="3"
          fill={color}
        />
      )}
    </svg>
  );
}

// ===================== MAIN DASHBOARD COMPONENT =====================

export default function DashboardPage() {
  const { user } = useAuth();
  const [MONTHLY_SALES_DATA, setMonthlySalesData] = useState<MonthlySalesDatum[]>([]);
  const [SALES_CATEGORIES, setSalesCategories] = useState<SalesCategoryDatum[]>([]);
  const [CENTERS_CHART_DATA, setCentersChartData] = useState<CenterChartDatum[]>([]);
  const [VISIT_TYPES_DATA, setVisitTypesData] = useState<VisitTypeDatum[]>([]);
  const [ENGINEER_VISITS, setEngineerVisits] = useState<EngineerVisitDatum[]>([]);
  const [FUNNEL_STAGES_DATA, setFunnelStagesData] = useState<FunnelStageDatum[]>([]);
  const [PAYMENT_METHODS, setPaymentMethods] = useState<PaymentMethodDatum[]>([]);

  useEffect(() => {
    let active = true;
    const loader =
      user?.role === "admin"
        ? dashboardService.adminDashboard({ range: "this_month" })
        : dashboardService.engineerDashboard({ scope: "me" });

    loader
      .then((res) => {
        if (!active) return;
        const d = (res.data ?? {}) as Record<string, unknown>;
        const charts = (d.charts ?? {}) as Record<string, unknown>;
        const colors = ["#059669", "#2563eb", "#7c3aed", "#d97706", "#e11d48", "#0d9488"];

        const rawVisitsByType = Array.isArray(charts.visits_by_type)
          ? charts.visits_by_type
          : Array.isArray(d.visit_types)
            ? d.visit_types
            : [];
        if (rawVisitsByType.length > 0) {
          const totalV =
            rawVisitsByType.reduce(
              (acc, item) => acc + Number((item as Record<string, unknown>).count ?? 0),
              0
            ) || 1;
          setVisitTypesData(
            rawVisitsByType.map((item, idx) => {
              const obj = item as Record<string, unknown>;
              const count = Number(obj.count ?? 0);
              return {
                type: String(obj.label ?? obj.type ?? ""),
                count,
                color: colors[idx % colors.length],
                pct: Math.round((count / totalV) * 100),
              };
            })
          );
        }

        const rawSalesByType = Array.isArray(charts.sales_by_type)
          ? charts.sales_by_type
          : Array.isArray(d.sales_categories)
            ? d.sales_categories
            : [];
        if (rawSalesByType.length > 0) {
          const totalS =
            rawSalesByType.reduce(
              (acc, item) =>
                acc +
                Number(
                  (item as Record<string, unknown>).amount ??
                    (item as Record<string, unknown>).revenue ??
                    0
                ),
              0
            ) || 1;
          setSalesCategories(
            rawSalesByType.map((item, idx) => {
              const obj = item as Record<string, unknown>;
              const amount = Number(obj.amount ?? obj.revenue ?? 0);
              return {
                name: String(obj.label ?? obj.name ?? obj.type ?? ""),
                amount,
                percentage: Math.round((amount / totalS) * 1000) / 10,
                color: colors[idx % colors.length],
                sub: String(obj.sub ?? ""),
              };
            })
          );
        }

        if (Array.isArray(d.visits_by_engineer)) {
          setEngineerVisits(
            d.visits_by_engineer.map((item, idx) => {
              const obj = item as Record<string, unknown>;
              return {
                name: String(obj.engineer_name ?? obj.name ?? ""),
                visits: Number(obj.visits_count ?? obj.visits ?? 0),
                dealsK: Math.round(Number(obj.revenue ?? 0) / 1000),
                color: colors[idx % colors.length],
              };
            })
          );
        }

        if (Array.isArray(d.monthly_sales)) {
          setMonthlySalesData(d.monthly_sales as MonthlySalesDatum[]);
        }
        if (Array.isArray(d.centers_activity)) {
          setCentersChartData(d.centers_activity as CenterChartDatum[]);
        }
        if (Array.isArray(d.funnel_stages)) {
          setFunnelStagesData(d.funnel_stages as FunnelStageDatum[]);
        }
        if (Array.isArray(d.payment_methods)) {
          setPaymentMethods(d.payment_methods as PaymentMethodDatum[]);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load dashboard data."
        );
      });
    return () => {
      active = false;
    };
  }, [user?.role]);

  // Area Chart Toggle
  const [salesViewMode, setSalesViewMode] = useState<"both" | "revenue" | "collected">("both");
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);

  // Donut Chart Hover
  const [hoveredCategory, setHoveredCategory] = useState<number | null>(null);

  // Center Chart Hover
  const [hoveredCenter, setHoveredCenter] = useState<number | null>(null);

  // Calculations for Area Chart Coordinates
  const chartW = 560;
  const chartH = 210;
  const padLeft = 55;
  const padRight = 20;
  const padTop = 15;
  const padBottom = 30;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;
  const maxRevenueVal = 1000000;
  const denomSales = Math.max(MONTHLY_SALES_DATA.length - 1, 1);

  const revPoints = MONTHLY_SALES_DATA.map((d, i) => {
    const x = padLeft + (i / denomSales) * plotW;
    const y = padTop + plotH - (d.revenue / maxRevenueVal) * plotH;
    return { x, y, ...d };
  });

  const colPoints = MONTHLY_SALES_DATA.map((d, i) => {
    const x = padLeft + (i / denomSales) * plotW;
    const y = padTop + plotH - (d.collected / maxRevenueVal) * plotH;
    return { x, y, ...d };
  });

  const revPathStr = revPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const colPathStr = colPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  const revAreaStr =
    revPoints.length > 0
      ? `${revPathStr} L ${revPoints[revPoints.length - 1].x} ${padTop + plotH} L ${revPoints[0].x} ${padTop + plotH} Z`
      : "";
  const colAreaStr =
    colPoints.length > 0
      ? `${colPathStr} L ${colPoints[colPoints.length - 1].x} ${padTop + plotH} L ${colPoints[0].x} ${padTop + plotH} Z`
      : "";

  // Calculations for Donut Chart
  const totalCategoryAmount = SALES_CATEGORIES.reduce((s, c) => s + c.amount, 0);
  const safeTotalCategoryAmount = totalCategoryAmount || 1;
  const radius = 68;
  const strokeW = 28;
  const circumference = 2 * Math.PI * radius;

  const donutSlices = SALES_CATEGORIES.map((cat, idx) => {
    const prevSum = SALES_CATEGORIES.slice(0, idx).reduce((sum, item) => sum + item.amount, 0);
    const strokeDashoffset = -((prevSum / safeTotalCategoryAmount) * circumference);
    const strokeDasharray = `${(cat.amount / safeTotalCategoryAmount) * circumference} ${circumference}`;
    return { ...cat, strokeDasharray, strokeDashoffset, idx };
  });

  const activeCategory = hoveredCategory !== null ? SALES_CATEGORIES[hoveredCategory] : null;

  // Center Multi-Series Bar Chart Coordinates
  const barChartW = 540;
  const barChartH = 210;
  const bPadL = 35;
  const bPadR = 15;
  const bPadT = 15;
  const bPadB = 35;
  const bPlotW = barChartW - bPadL - bPadR;
  const bPlotH = barChartH - bPadT - bPadB;
  const maxCenterVal = 5;

  const groupWidth = bPlotW / Math.max(CENTERS_CHART_DATA.length, 1);
  const barWidth = 11;

  return (
    <div className={styles.container}>
      {/* ================= HEADER ================= */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>
            <FontAwesomeIcon icon={faChartLine} style={{ marginRight: "10px", color: "#059669" }} />
            Executive Analytics Dashboard
          </h1>
          <p className={styles.pageSubtitle}>
            Live charts for medical device sales, field visits, and eye center performance.
          </p>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.datePill}>
            <FontAwesomeIcon icon={faCalendarDays} />
            <span>Q3 & Q4 2026</span>
          </div>
          <Link href="/sales" className={styles.quickNavBtn}>
            <span>Manage Sales</span>
            <FontAwesomeIcon icon={faArrowRight} />
          </Link>
        </div>
      </div>

      {/* ================= KPI CARDS WITH SPARKLINES ================= */}
      <div className={styles.kpiGrid}>
        {/* Total Revenue */}
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Total Revenue</span>
            <div className={`${styles.kpiIconWrapper} ${styles.iconGreen}`}>
              <FontAwesomeIcon icon={faSackDollar} />
            </div>
          </div>
          <div className={styles.kpiBody}>
            <div className={styles.kpiNumbers}>
              <span className={styles.kpiValue}>EGP 646,000</span>
              <span className={styles.kpiSubtitle}>Across 4 signed deals</span>
              <div className={`${styles.kpiBadge} ${styles.badgeUp}`}>
                <span>↑ +18.4% vs last mo</span>
              </div>
            </div>
            <MiniSparkline points={[210, 290, 424, 646, 860]} color="#059669" />
          </div>
        </div>

        {/* Total Collected */}
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Cash Collected</span>
            <div className={`${styles.kpiIconWrapper} ${styles.iconBlue}`}>
              <FontAwesomeIcon icon={faMoneyBill} />
            </div>
          </div>
          <div className={styles.kpiBody}>
            <div className={styles.kpiNumbers}>
              <span className={styles.kpiValue}>EGP 486,000</span>
              <span className={styles.kpiSubtitle}>75.2% Collection rate</span>
              <div className={`${styles.kpiBadge} ${styles.badgeUp}`}>
                <span>EGP 160K pending</span>
              </div>
            </div>
            <MiniSparkline points={[170, 230, 304, 486, 620]} color="#2563eb" />
          </div>
        </div>

        {/* Field Visits */}
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Field Visits</span>
            <div className={`${styles.kpiIconWrapper} ${styles.iconPurple}`}>
              <FontAwesomeIcon icon={faWrench} />
            </div>
          </div>
          <div className={styles.kpiBody}>
            <div className={styles.kpiNumbers}>
              <span className={styles.kpiValue}>12 Visits</span>
              <span className={styles.kpiSubtitle}>First-time & maintenance</span>
              <div className={`${styles.kpiBadge} ${styles.badgeNeutral}`}>
                <span>4 active engineers</span>
              </div>
            </div>
            <MiniSparkline points={[2, 3, 5, 8, 12]} color="#7c3aed" />
          </div>
        </div>

        {/* Active Centers & Devices */}
        <div className={styles.kpiCard}>
          <div className={styles.kpiHeader}>
            <span className={styles.kpiLabel}>Center Coverage</span>
            <div className={`${styles.kpiIconWrapper} ${styles.iconAmber}`}>
              <FontAwesomeIcon icon={faHospital} />
            </div>
          </div>
          <div className={styles.kpiBody}>
            <div className={styles.kpiNumbers}>
              <span className={styles.kpiValue}>8 Centers</span>
              <span className={styles.kpiSubtitle}>12 Our Devices installed</span>
              <div className={`${styles.kpiBadge} ${styles.badgeUp}`}>
                <span>4 Governorates</span>
              </div>
            </div>
            <MiniSparkline points={[3, 4, 6, 7, 8]} color="#d97706" />
          </div>
        </div>
      </div>

      {/* ================= ROW 1: SALES TREND AREA CHART + CATEGORY DONUT CHART ================= */}
      <div className={styles.chartsRow2}>
        {/* CHART 1: Area Chart - Monthly Sales & Collection */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Revenue &amp; Cash Collection Trend</h3>
              <p className={styles.chartSubtitle}>
                Monthly progression of contracted deal value vs collected cash (EGP)
              </p>
            </div>
            <div className={styles.chartControls}>
              <button
                className={`${styles.toggleBtn} ${salesViewMode === "both" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("both")}
              >
                Both
              </button>
              <button
                className={`${styles.toggleBtn} ${salesViewMode === "revenue" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("revenue")}
              >
                Revenue
              </button>
              <button
                className={`${styles.toggleBtn} ${salesViewMode === "collected" ? styles.toggleBtnActive : ""}`}
                onClick={() => setSalesViewMode("collected")}
              >
                Collected
              </button>
            </div>
          </div>

          <div className={styles.chartCardBody}>
            <div className={styles.areaChartWrapper}>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className={styles.svgChart}>
                <defs>
                  {/* Revenue Gradient */}
                  <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#059669" stopOpacity="0.0" />
                  </linearGradient>
                  {/* Collected Gradient */}
                  <linearGradient id="collectedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Y-Axis Horizontal Gridlines */}
                {[0, 250000, 500000, 750000, 1000000].map((val) => {
                  const y = padTop + plotH - (val / maxRevenueVal) * plotH;
                  return (
                    <g key={val}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={padLeft + plotW}
                        y2={y}
                        className={styles.chartGridLine}
                      />
                      <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className={styles.axisText}>
                        {val === 0 ? "0" : `${val / 1000}K`}
                      </text>
                    </g>
                  );
                })}

                {/* X-Axis Month Labels */}
                {MONTHLY_SALES_DATA.map((d, i) => {
                  const x = padLeft + (i / denomSales) * plotW;
                  return (
                    <text
                      key={d.month}
                      x={x}
                      y={padTop + plotH + 20}
                      textAnchor="middle"
                      className={styles.axisText}
                    >
                      {d.month}
                    </text>
                  );
                })}

                {/* Area Fills */}
                {(salesViewMode === "both" || salesViewMode === "revenue") && (
                  <path d={revAreaStr} fill="url(#revenueGrad)" />
                )}
                {(salesViewMode === "both" || salesViewMode === "collected") && (
                  <path d={colAreaStr} fill="url(#collectedGrad)" />
                )}

                {/* Lines */}
                {(salesViewMode === "both" || salesViewMode === "revenue") && (
                  <path
                    d={revPathStr}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {(salesViewMode === "both" || salesViewMode === "collected") && (
                  <path
                    d={colPathStr}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Interactive Points */}
                {MONTHLY_SALES_DATA.map((d, idx) => {
                  const revP = revPoints[idx];
                  const colP = colPoints[idx];
                  const isHovered = hoveredPointIndex === idx;
                  return (
                    <g
                      key={d.month}
                      onMouseEnter={() => setHoveredPointIndex(idx)}
                      onMouseLeave={() => setHoveredPointIndex(null)}
                      style={{ cursor: "pointer" }}
                    >
                      {/* Vertical indicator line on hover */}
                      {isHovered && (
                        <line
                          x1={revP.x}
                          y1={padTop}
                          x2={revP.x}
                          y2={padTop + plotH}
                          stroke="#cbd5e1"
                          strokeDasharray="3 3"
                          strokeWidth="1.5"
                        />
                      )}

                      {/* Revenue point */}
                      {(salesViewMode === "both" || salesViewMode === "revenue") && (
                        <circle
                          cx={revP.x}
                          cy={revP.y}
                          r={isHovered ? 6 : 4}
                          fill="#ffffff"
                          stroke="#059669"
                          strokeWidth="3"
                        />
                      )}

                      {/* Collected point */}
                      {(salesViewMode === "both" || salesViewMode === "collected") && (
                        <circle
                          cx={colP.x}
                          cy={colP.y}
                          r={isHovered ? 5.5 : 3.5}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth="2.5"
                        />
                      )}

                      {/* Invisible wider hover hit target */}
                      <rect
                        x={revP.x - 25}
                        y={padTop}
                        width={50}
                        height={plotH}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Floating Tooltip */}
              {hoveredPointIndex !== null && (
                <div
                  className={styles.chartTooltipFloating}
                  style={{
                    left: `${(revPoints[hoveredPointIndex].x / chartW) * 100}%`,
                    top: `${(Math.min(revPoints[hoveredPointIndex].y, colPoints[hoveredPointIndex].y) / chartH) * 100}%`,
                  }}
                >
                  <div className={styles.chartTooltipTitle}>
                    {MONTHLY_SALES_DATA[hoveredPointIndex].month} 2026
                  </div>
                  {(salesViewMode === "both" || salesViewMode === "revenue") && (
                    <div className={styles.chartTooltipRow} style={{ color: "#34d399" }}>
                      ● Revenue: EGP {MONTHLY_SALES_DATA[hoveredPointIndex].revenue.toLocaleString()}
                    </div>
                  )}
                  {(salesViewMode === "both" || salesViewMode === "collected") && (
                    <div className={styles.chartTooltipRow} style={{ color: "#60a5fa" }}>
                      ● Collected: EGP {MONTHLY_SALES_DATA[hoveredPointIndex].collected.toLocaleString()}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Legend */}
            <div className={styles.chartLegendRow}>
              <div
                className={styles.legendItem}
                onClick={() => setSalesViewMode(salesViewMode === "revenue" ? "both" : "revenue")}
              >
                <div className={styles.legendDot} style={{ backgroundColor: "#059669" }} />
                <span>Total Revenue (EGP 646K)</span>
              </div>
              <div
                className={styles.legendItem}
                onClick={() => setSalesViewMode(salesViewMode === "collected" ? "both" : "collected")}
              >
                <div className={styles.legendDot} style={{ backgroundColor: "#2563eb" }} />
                <span>Collected Cash (EGP 486K)</span>
              </div>
            </div>
          </div>
        </div>

        {/* CHART 2: Donut Chart - Sales Distribution by Category */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Sales by Category</h3>
              <p className={styles.chartSubtitle}>Share of device vs maintenance vs consumable sales</p>
            </div>
            <Link href="/sales" className={styles.viewPageLink}>
              Details →
            </Link>
          </div>

          <div className={styles.chartCardBody}>
            <div className={styles.donutContainer}>
              {/* Donut SVG */}
              <div className={styles.donutSvgWrapper}>
                <svg viewBox="0 0 190 190" className={styles.donutSvg}>
                  {donutSlices.map((slice) => {
                    const isHovered = hoveredCategory === slice.idx;
                    return (
                      <circle
                        key={slice.name}
                        cx="95"
                        cy="95"
                        r={radius}
                        fill="transparent"
                        stroke={slice.color}
                        strokeWidth={isHovered ? strokeW + 5 : strokeW}
                        strokeDasharray={slice.strokeDasharray}
                        strokeDashoffset={slice.strokeDashoffset}
                        className={styles.donutSegment}
                        onMouseEnter={() => setHoveredCategory(slice.idx)}
                        onMouseLeave={() => setHoveredCategory(null)}
                      />
                    );
                  })}
                </svg>

                {/* Donut Center Hole Text */}
                <div className={styles.donutCenterText}>
                  <span className={styles.donutCenterValue}>
                    {activeCategory
                      ? `${activeCategory.percentage}%`
                      : `EGP ${Math.round(totalCategoryAmount / 1000)}K`}
                  </span>
                  <span className={styles.donutCenterLabel}>
                    {activeCategory ? activeCategory.name : "Total Deals"}
                  </span>
                </div>
              </div>

              {/* Legend with interactive rows */}
              <div className={styles.donutLegendList}>
                {SALES_CATEGORIES.map((cat, idx) => (
                  <div
                    key={cat.name}
                    className={`${styles.donutLegendRow} ${hoveredCategory === idx ? styles.donutLegendRowActive : ""}`}
                    onMouseEnter={() => setHoveredCategory(idx)}
                    onMouseLeave={() => setHoveredCategory(null)}
                  >
                    <div className={styles.donutLegendLeft}>
                      <div className={styles.donutColorSquare} style={{ backgroundColor: cat.color }} />
                      <div>
                        <div className={styles.donutLegendName}>{cat.name}</div>
                        <div style={{ fontSize: "11px", color: "#94a3b8" }}>{cat.sub}</div>
                      </div>
                    </div>
                    <div className={styles.donutLegendStats}>
                      <span className={styles.donutLegendAmount}>
                        EGP {cat.amount.toLocaleString()}
                      </span>
                      <span className={styles.donutLegendPercent}>{cat.percentage}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= ROW 2: CENTER COMPARISON BAR CHART + VISITS BY TYPE ================= */}
      <div className={styles.chartsRowEqual}>
        {/* CHART 3: Grouped Bar Chart - Center Activity Comparison */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Center Activity Comparison</h3>
              <p className={styles.chartSubtitle}>
                Installed devices vs logged visits vs doctors across key accounts
              </p>
            </div>
            <Link href="/centers" className={styles.viewPageLink}>
              All Centers →
            </Link>
          </div>

          <div className={styles.chartCardBody}>
            <div className={styles.barChartWrapper}>
              <svg viewBox={`0 0 ${barChartW} ${barChartH}`} className={styles.svgChart}>
                {/* Horizontal Gridlines */}
                {[0, 1, 2, 3, 4, 5].map((val) => {
                  const y = bPadT + bPlotH - (val / maxCenterVal) * bPlotH;
                  return (
                    <g key={val}>
                      <line
                        x1={bPadL}
                        y1={y}
                        x2={bPadL + bPlotW}
                        y2={y}
                        className={styles.chartGridLine}
                      />
                      <text x={bPadL - 8} y={y + 3.5} textAnchor="end" className={styles.axisText}>
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Bars Grouped by Center */}
                {CENTERS_CHART_DATA.map((center, idx) => {
                  const groupX = bPadL + idx * groupWidth;
                  const centerX = groupX + groupWidth / 2;

                  // Bar 1: Devices
                  const devH = (center.devices / maxCenterVal) * bPlotH;
                  const devY = bPadT + bPlotH - devH;
                  const devX = centerX - barWidth * 1.6;

                  // Bar 2: Visits
                  const visH = (center.visits / maxCenterVal) * bPlotH;
                  const visY = bPadT + bPlotH - visH;
                  const visX = centerX - barWidth * 0.5;

                  // Bar 3: Doctors
                  const docH = (center.doctors / maxCenterVal) * bPlotH;
                  const docY = bPadT + bPlotH - docH;
                  const docX = centerX + barWidth * 0.6;

                  const isHovered = hoveredCenter === idx;

                  return (
                    <g
                      key={center.name}
                      onMouseEnter={() => setHoveredCenter(idx)}
                      onMouseLeave={() => setHoveredCenter(null)}
                      style={{ cursor: "pointer" }}
                    >
                      {/* Highlight column band on hover */}
                      {isHovered && (
                        <rect
                          x={groupX + 4}
                          y={bPadT}
                          width={groupWidth - 8}
                          height={bPlotH}
                          fill="#f8fafc"
                          rx="4"
                        />
                      )}

                      {/* Device Bar */}
                      <rect
                        x={devX}
                        y={devY}
                        width={barWidth}
                        height={devH}
                        fill="#059669"
                        rx="3"
                        className={styles.barRect}
                      />

                      {/* Visit Bar */}
                      <rect
                        x={visX}
                        y={visY}
                        width={barWidth}
                        height={visH}
                        fill="#7c3aed"
                        rx="3"
                        className={styles.barRect}
                      />

                      {/* Doctor Bar */}
                      <rect
                        x={docX}
                        y={docY}
                        width={barWidth}
                        height={docH}
                        fill="#2563eb"
                        rx="3"
                        className={styles.barRect}
                      />

                      {/* Center Label below axis */}
                      <text
                        x={centerX}
                        y={bPadT + bPlotH + 18}
                        textAnchor="middle"
                        className={styles.axisText}
                        style={{
                          fontWeight: isHovered ? 700 : 500,
                          fill: isHovered ? "#0f172a" : "#64748b",
                        }}
                      >
                        {center.name.split(" ")[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Center Tooltip on Hover */}
              {hoveredCenter !== null && (
                <div
                  className={styles.chartTooltipFloating}
                  style={{
                    left: `${((bPadL + (hoveredCenter + 0.5) * groupWidth) / barChartW) * 100}%`,
                    top: "15%",
                  }}
                >
                  <div className={styles.chartTooltipTitle}>
                    {CENTERS_CHART_DATA[hoveredCenter].name} ({CENTERS_CHART_DATA[hoveredCenter].gov})
                  </div>
                  <div className={styles.chartTooltipRow} style={{ color: "#34d399" }}>
                    ● Devices Installed: {CENTERS_CHART_DATA[hoveredCenter].devices}
                  </div>
                  <div className={styles.chartTooltipRow} style={{ color: "#c084fc" }}>
                    ● Field Visits: {CENTERS_CHART_DATA[hoveredCenter].visits}
                  </div>
                  <div className={styles.chartTooltipRow} style={{ color: "#60a5fa" }}>
                    ● Practicing Doctors: {CENTERS_CHART_DATA[hoveredCenter].doctors}
                  </div>
                  <div style={{ marginTop: "4px", fontSize: "11px", color: "#e2e8f0" }}>
                    Deals: EGP {CENTERS_CHART_DATA[hoveredCenter].salesK}K
                  </div>
                </div>
              )}
            </div>

            {/* Legend */}
            <div className={styles.chartLegendRow}>
              <div className={styles.legendItem}>
                <div className={styles.legendDot} style={{ backgroundColor: "#059669" }} />
                <span>Our Devices</span>
              </div>
              <div className={styles.legendItem}>
                <div className={styles.legendDot} style={{ backgroundColor: "#7c3aed" }} />
                <span>Field Visits</span>
              </div>
              <div className={styles.legendItem}>
                <div className={styles.legendDot} style={{ backgroundColor: "#2563eb" }} />
                <span>Doctors Linked</span>
              </div>
            </div>
          </div>
        </div>

        {/* CHART 4: Visits Breakdown & Field Engineer Performance */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Visits by Type &amp; Engineer</h3>
              <p className={styles.chartSubtitle}>
                Service distribution across maintenance, demos, and collection visits
              </p>
            </div>
            <Link href="/visits" className={styles.viewPageLink}>
              All Visits →
            </Link>
          </div>

          <div className={styles.chartCardBody}>
            {/* Horizontal Stacked Bar of Visit Types */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 600 }}>
                <span>Visit Types Breakdown</span>
                <span style={{ color: "#64748b" }}>12 Total Visits</span>
              </div>
              {/* Segmented Bar */}
              <div
                style={{
                  height: "22px",
                  borderRadius: "6px",
                  overflow: "hidden",
                  display: "flex",
                  width: "100%",
                }}
              >
                {VISIT_TYPES_DATA.map((t) => (
                  <div
                    key={t.type}
                    style={{
                      width: `${t.pct}%`,
                      backgroundColor: t.color,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#ffffff",
                      fontSize: "10.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                    title={`${t.type}: ${t.count} visits (${t.pct}%)`}
                  >
                    {t.pct >= 15 ? `${t.count}` : ""}
                  </div>
                ))}
              </div>

              {/* Visit Type Pills */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                {VISIT_TYPES_DATA.map((t) => (
                  <div key={t.type} style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "11px", color: "#475569" }}>
                    <span style={{ width: "8px", height: "8px", borderRadius: "2px", backgroundColor: t.color }} />
                    <span>{t.type} ({t.count})</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Engineer Leaderboard Horizontal Bars */}
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#1e293b" }}>
                Engineer Field Load &amp; Associated Sales
              </span>
              {ENGINEER_VISITS.map((eng) => {
                const maxV = Math.max(...ENGINEER_VISITS.map((e) => e.visits), 1);
                const widthPct = Math.round((eng.visits / maxV) * 100);
                return (
                  <div key={eng.name} className={styles.progressItem}>
                    <div className={styles.progressHeader}>
                      <span className={styles.progressName}>{eng.name}</span>
                      <span className={styles.progressValue}>
                        {eng.visits} visits · EGP {eng.dealsK}K sales
                      </span>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFill}
                        style={{ width: `${widthPct}%`, backgroundColor: eng.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ================= ROW 3: SALES FUNNEL PIPELINE + PAYMENT & CASHFLOW ================= */}
      <div className={styles.chartsRowEqual}>
        {/* CHART 5: Sales Pipeline Funnel Conversion Chart */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Sales Pipeline &amp; Funnel Conversion</h3>
              <p className={styles.chartSubtitle}>
                Progression from qualified lead to won contract
              </p>
            </div>
            <Link href="/funnel" className={styles.viewPageLink}>
              Open Funnel →
            </Link>
          </div>

          <div className={styles.chartCardBody}>
            <div className={styles.funnelChartWrapper}>
              {FUNNEL_STAGES_DATA.map((stage) => {
                const maxCount = FUNNEL_STAGES_DATA[0]?.count || 1;
                const barWidthPct = Math.max(12, Math.round((stage.count / maxCount) * 100));
                return (
                  <div key={stage.name} className={styles.funnelStepRow}>
                    <div className={styles.funnelLabelCol}>
                      <span>{stage.name}</span>
                    </div>
                    <div className={styles.funnelBarCol}>
                      <div className={styles.funnelBarOuter}>
                        <div
                          className={styles.funnelBarFill}
                          style={{
                            width: `${barWidthPct}%`,
                            backgroundColor: stage.color,
                          }}
                        >
                          {stage.count}
                        </div>
                      </div>
                      <div className={styles.funnelValueBadge}>{stage.valueText}</div>
                      <div className={styles.funnelConversionText}>{stage.rate}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CHART 6: Payment Methods & Collection Status */}
        <div className={styles.chartCard}>
          <div className={styles.chartCardHeader}>
            <div className={styles.chartTitleBlock}>
              <h3 className={styles.chartTitle}>Payment Method Distribution</h3>
              <p className={styles.chartSubtitle}>
                Cash payments vs installment schedules vs trade-ins
              </p>
            </div>
            <span style={{ fontSize: "12px", color: "#059669", fontWeight: 700 }}>
              EGP 646,000 Total
            </span>
          </div>

          <div className={styles.chartCardBody}>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Payment Method Bars */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {PAYMENT_METHODS.map((pm) => {
                  const pct = Math.round((pm.amount / 646000) * 100) || 0;
                  return (
                    <div key={pm.method} className={styles.progressItem}>
                      <div className={styles.progressHeader}>
                        <span className={styles.progressName}>
                          {pm.method} ({pm.count} deals)
                        </span>
                        <span className={styles.progressValue}>
                          EGP {pm.amount.toLocaleString()} ({pct}%)
                        </span>
                      </div>
                      <div className={styles.progressTrack}>
                        <div
                          className={styles.progressFill}
                          style={{
                            width: `${pct}%`,
                            backgroundColor: pm.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Summary Cards */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "10px",
                  paddingTop: "6px",
                }}
              >
                <div
                  style={{
                    padding: "12px",
                    background: "#ecfdf5",
                    borderRadius: "8px",
                    border: "1px solid #d1fae5",
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "#065f46" }}>
                    FULLY PAID
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#047857" }}>
                    2 Deals
                  </div>
                  <div style={{ fontSize: "11px", color: "#059669" }}>EGP 386,000</div>
                </div>

                <div
                  style={{
                    padding: "12px",
                    background: "#eff6ff",
                    borderRadius: "8px",
                    border: "1px solid #dbeafe",
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "#1e40af" }}>
                    ACTIVE PLAN
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1d4ed8" }}>
                    1 Deal
                  </div>
                  <div style={{ fontSize: "11px", color: "#2563eb" }}>EGP 40,000 pending</div>
                </div>

                <div
                  style={{
                    padding: "12px",
                    background: "#fef2f2",
                    borderRadius: "8px",
                    border: "1px solid #fee2e2",
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "#991b1b" }}>
                    OVERDUE
                  </div>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#b91c1c" }}>
                    1 Deal
                  </div>
                  <div style={{ fontSize: "11px", color: "#dc2626" }}>EGP 120,000 due</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
