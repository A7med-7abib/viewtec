"use client";

import React, { useState } from "react";
import styles from "../../dashboard.module.css";

export function formatCompactNum(val: number): string {
  if (val === 0) return "0";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1000) return `${Math.round(val / 1000)}K`;
  return String(Math.round(val));
}

export function truncateChartLabel(label: string, maxLen = 12): string {
  if (!label) return "";
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}

export function computeNiceMax(
  rawMax: number,
  fallback = 4,
  stepMin = 1,
): number {
  if (rawMax <= 0) return fallback;
  const padded = rawMax * 1.15;
  const magnitude = Math.pow(
    10,
    Math.floor(Math.log10(Math.max(padded, stepMin))),
  );
  const norm = padded / magnitude;
  const niceNorm =
    norm <= 1.2
      ? 1.2
      : norm <= 2
        ? 2
        : norm <= 4
          ? 4
          : norm <= 5
            ? 5
            : norm <= 8
              ? 8
              : 10;
  return Math.max(stepMin, Math.ceil((niceNorm * magnitude) / 4) * 4);
}

export function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function getFloatingTooltipStyle(
  pctX: number,
  pctY: number,
  fixedTopPx?: number,
): React.CSSProperties {
  const horiz: React.CSSProperties =
    pctX < 32
      ? { left: "8px" }
      : pctX > 68
        ? { right: "8px" }
        : { left: `${pctX}%` };
  const tx = pctX >= 32 && pctX <= 68 ? "-50%" : "0";

  if (fixedTopPx !== undefined) {
    return {
      ...horiz,
      top: `${fixedTopPx}px`,
      transform: `translate(${tx}, 0)`,
    };
  }

  const placeBelow = pctY < 42;
  const ty = placeBelow ? "0" : "-108%";
  return {
    ...horiz,
    top: placeBelow ? `${Math.min(pctY + 8, 66)}%` : `${pctY}%`,
    transform: `translate(${tx}, ${ty})`,
  };
}

// ==================== MULTI-LINE / DUAL-AREA TREND CHART ====================

export interface TrendDatum {
  label: string;
  revenue: number;
  collected: number;
}

export function RevenueTrendChart({
  data,
  viewMode,
  onViewModeChange,
  totalRevenue,
  totalCollected,
  emptyText,
}: {
  data: TrendDatum[];
  viewMode: "both" | "revenue" | "collected";
  onViewModeChange: (mode: "both" | "revenue" | "collected") => void;
  totalRevenue: number;
  totalCollected: number;
  emptyText: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <div className={styles.emptyChartHint}>{emptyText}</div>;
  }

  const chartW = 620;
  const chartH = 222;
  const padLeft = 54;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;

  const maxRaw = Math.max(
    ...data.map((d) => Math.max(d.revenue, d.collected)),
    0,
  );
  const maxVal = maxRaw > 0 ? Math.ceil(maxRaw * 1.15) : 1000;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));
  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

  const revPoints = data.map((d, i) => ({
    x: data.length === 1 ? padLeft + plotW / 2 : padLeft + i * stepX,
    y: padTop + plotH - (d.revenue / maxVal) * plotH,
    ...d,
  }));
  const colPoints = data.map((d, i) => ({
    x: data.length === 1 ? padLeft + plotW / 2 : padLeft + i * stepX,
    y: padTop + plotH - (d.collected / maxVal) * plotH,
    ...d,
  }));

  const revPath = buildSmoothPath(revPoints);
  const colPath = buildSmoothPath(colPoints);
  const revArea =
    revPoints.length > 1
      ? `${revPath} L ${revPoints[revPoints.length - 1].x} ${padTop + plotH} L ${revPoints[0].x} ${padTop + plotH} Z`
      : "";
  const colArea =
    colPoints.length > 1
      ? `${colPath} L ${colPoints[colPoints.length - 1].x} ${padTop + plotH} L ${colPoints[0].x} ${padTop + plotH} Z`
      : "";

  const labelStep = data.length > 16 ? Math.ceil(data.length / 10) : 1;

  return (
    <>
      <div className={styles.areaChartWrapper}>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className={styles.svgChart}>
          <defs>
            <linearGradient id="vtRevAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="vtColAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {ticks.map((val, idx) => {
            const y = padTop + plotH - (val / maxVal) * plotH;
            return (
              <g key={`t-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  className={styles.chartGridLine}
                  style={idx === 0 ? { stroke: "#cbd5e1" } : undefined}
                />
                <text
                  x={padLeft - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  className={styles.axisText}
                >
                  {val === 0
                    ? "0"
                    : val >= 1000
                      ? `${Math.round(val / 1000)}K`
                      : val}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            if (i % labelStep !== 0 && i !== data.length - 1) return null;
            const x = revPoints[i].x;
            return (
              <text
                key={`x-${d.label}-${i}`}
                x={x}
                y={padTop + plotH + 20}
                textAnchor="middle"
                className={styles.axisText}
                style={{ fontSize: data.length >= 10 ? "10px" : "11px" }}
              >
                {d.label}
              </text>
            );
          })}

          {revArea && (viewMode === "both" || viewMode === "revenue") && (
            <path
              d={revArea}
              fill="url(#vtRevAreaGrad)"
              className={styles.trendAreaAnimate}
            />
          )}
          {colArea && (viewMode === "both" || viewMode === "collected") && (
            <path
              d={colArea}
              fill="url(#vtColAreaGrad)"
              className={styles.trendAreaAnimate}
            />
          )}

          {(viewMode === "both" || viewMode === "revenue") && (
            <path
              d={revPath}
              pathLength={1}
              fill="none"
              stroke="#059669"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={styles.trendLineAnimate}
            />
          )}
          {(viewMode === "both" || viewMode === "collected") && (
            <path
              d={colPath}
              pathLength={1}
              fill="none"
              stroke="#2563eb"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={styles.trendLineAnimate}
              style={{ animationDelay: "120ms" }}
            />
          )}

          {data.map((d, idx) => {
            const rp = revPoints[idx];
            const cp = colPoints[idx];
            const isHov = hoveredIdx === idx;
            const hitW = data.length > 1 ? Math.max(stepX, 24) : 44;
            return (
              <g
                key={`pt-${d.label}-${idx}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: "pointer" }}
              >
                {isHov && (
                  <>
                    <line
                      x1={rp.x}
                      y1={padTop}
                      x2={rp.x}
                      y2={padTop + plotH}
                      stroke="#cbd5e1"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                    {(viewMode === "both" || viewMode === "revenue") && (
                      <circle
                        cx={rp.x}
                        cy={rp.y}
                        r={5.5}
                        fill="#059669"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                    )}
                    {(viewMode === "both" || viewMode === "collected") && (
                      <circle
                        cx={cp.x}
                        cy={cp.y}
                        r={5.5}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth="2.8"
                      />
                    )}
                  </>
                )}
                <rect
                  x={rp.x - hitW / 2}
                  y={padTop}
                  width={hitW}
                  height={plotH}
                  fill="transparent"
                />
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div
            className={styles.chartTooltipFloating}
            style={getFloatingTooltipStyle(
              (revPoints[hoveredIdx].x / chartW) * 100,
              (Math.min(revPoints[hoveredIdx].y, colPoints[hoveredIdx].y) /
                chartH) *
                100,
            )}
          >
            <div className={styles.chartTooltipTitle}>
              {data[hoveredIdx].label}
            </div>
            {(viewMode === "both" || viewMode === "revenue") && (
              <div
                className={styles.chartTooltipRow}
                style={{ color: "#88e0c5" }}
              >
                ● Revenue: EGP {data[hoveredIdx].revenue.toLocaleString()}
              </div>
            )}
            {(viewMode === "both" || viewMode === "collected") && (
              <div
                className={styles.chartTooltipRow}
                style={{ color: "#93c5fd" }}
              >
                ● Collected: EGP {data[hoveredIdx].collected.toLocaleString()}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.chartLegendRow}>
        <div
          className={styles.legendItem}
          onClick={() =>
            onViewModeChange(viewMode === "revenue" ? "both" : "revenue")
          }
        >
          <div
            className={styles.legendDot}
            style={{ backgroundColor: "#059669" }}
          />
          <span>Total Revenue (EGP {formatCompactNum(totalRevenue)})</span>
        </div>
        <div
          className={styles.legendItem}
          onClick={() =>
            onViewModeChange(viewMode === "collected" ? "both" : "collected")
          }
        >
          <div
            className={styles.legendDot}
            style={{ backgroundColor: "#2563eb" }}
          />
          <span>Collected Cash (EGP {formatCompactNum(totalCollected)})</span>
        </div>
      </div>
    </>
  );
}

// ==================== VERTICAL COLUMN CHART ====================

export interface ColumnDatum {
  key: string;
  label: string;
  value: number;
  topLabel?: string;
  color: string;
  tooltipLines: Array<{ text: string; color?: string }>;
  tooltipTitle?: string;
}

export function VerticalColumnChart({
  data,
  emptyText,
  heightClass = "colChartWrapper",
  viewBoxW = 500,
  viewBoxH = 200,
  labelMaxLen = 12,
  formatTick = (v) => String(v),
  activeIndex,
  onHoverIndex,
}: {
  data: ColumnDatum[];
  emptyText: string;
  heightClass?:
    | "colChartWrapper"
    | "colChartWrapperCompact"
    | "colChartWrapperTall";
  viewBoxW?: number;
  viewBoxH?: number;
  labelMaxLen?: number;
  formatTick?: (val: number) => string;
  activeIndex?: number | null;
  onHoverIndex?: (idx: number | null) => void;
}) {
  const [localHover, setLocalHover] = useState<number | null>(null);
  const hovered = activeIndex !== undefined ? activeIndex : localHover;
  const setHovered = (idx: number | null) => {
    setLocalHover(idx);
    onHoverIndex?.(idx);
  };

  if (data.length === 0) {
    return <div className={styles.emptyChartHint}>{emptyText}</div>;
  }

  const padL = 44;
  const padR = 14;
  const padT = 24;
  const padB = 28;
  const plotW = viewBoxW - padL - padR;
  const plotH = viewBoxH - padT - padB;
  const maxVal = computeNiceMax(Math.max(...data.map((d) => d.value), 0), 4, 4);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxVal * r));
  const slotW = plotW / Math.max(data.length, 1);
  const barW = Math.min(26, Math.max(12, slotW * 0.28));

  return (
    <div className={styles[heightClass]}>
      <svg viewBox={`0 0 ${viewBoxW} ${viewBoxH}`} className={styles.svgChart}>
        {ticks.map((val, idx) => {
          const y = padT + plotH - (val / maxVal) * plotH;
          return (
            <g key={`vt-tick-${idx}`}>
              <line
                x1={padL}
                y1={y}
                x2={padL + plotW}
                y2={y}
                className={styles.chartGridLine}
                style={idx === 0 ? { stroke: "#e2e8f0" } : undefined}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className={styles.axisText}
              >
                {formatTick(val)}
              </text>
            </g>
          );
        })}

        {data.map((item, idx) => {
          const cx = padL + (idx + 0.5) * slotW;
          const barH =
            item.value > 0 ? Math.max(6, (item.value / maxVal) * plotH) : 0;
          const y = padT + plotH - barH;
          const isHov = hovered === idx;
          return (
            <g
              key={item.key}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={barH}
                rx="8"
                fill={item.color}
                fillOpacity={hovered === null || isHov ? 0.96 : 0.42}
                className={`${styles.barRect} ${styles.barRiseAnimate}`}
                style={{ animationDelay: `${idx * 70}ms` }}
              />
              <text
                x={cx}
                y={Math.max(12, y - 7)}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill={isHov ? "#145c47" : "#334155"}
                className={styles.barLabelFade}
                style={{ animationDelay: `${idx * 70 + 260}ms` }}
              >
                {item.topLabel ?? item.value}
              </text>
              <text
                x={cx}
                y={padT + plotH + 18}
                textAnchor="middle"
                className={styles.axisText}
              >
                {truncateChartLabel(item.label, labelMaxLen)}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered !== null && data[hovered] && (
        <div
          className={styles.chartTooltipFloating}
          style={getFloatingTooltipStyle(
            ((padL + (hovered + 0.5) * slotW) / viewBoxW) * 100,
            24,
          )}
        >
          <div className={styles.chartTooltipTitle}>
            {data[hovered].tooltipTitle ?? data[hovered].label}
          </div>
          {data[hovered].tooltipLines.map((line, i) => (
            <div
              key={i}
              className={styles.chartTooltipRow}
              style={{ color: line.color ?? "#e2e8f0" }}
            >
              {line.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== GROUPED VERTICAL COLUMN CHART ====================

export interface GroupedSeriesConfig {
  key: string;
  label: string;
  color: string;
  axis?: "left" | "right";
  suffix?: string;
}

export interface GroupedColumnDatum {
  key: string;
  label: string;
  axisLabel?: string;
  chipSub?: string;
  values: Record<string, number>;
  tooltipTitle: string;
  tooltipLines: Array<{ text: string; color?: string }>;
}

export function GroupedColumnChart({
  data,
  series,
  emptyText,
  heightClass = "colChartWrapperTall",
  viewBoxW = 540,
  viewBoxH = 220,
  showIndexChips = true,
  rightAxisLabelSuffix = "K",
}: {
  data: GroupedColumnDatum[];
  series: GroupedSeriesConfig[];
  emptyText: string;
  heightClass?:
    | "colChartWrapper"
    | "colChartWrapperCompact"
    | "colChartWrapperTall";
  viewBoxW?: number;
  viewBoxH?: number;
  showIndexChips?: boolean;
  rightAxisLabelSuffix?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return <div className={styles.emptyChartHint}>{emptyText}</div>;
  }

  const hasRightAxis = series.some((s) => s.axis === "right");
  const leftKeys = series
    .filter((s) => (s.axis ?? "left") === "left")
    .map((s) => s.key);
  const rightKeys = series.filter((s) => s.axis === "right").map((s) => s.key);

  const leftRawMax = Math.max(
    ...data.flatMap((d) => leftKeys.map((k) => d.values[k] ?? 0)),
    0,
  );
  const rightRawMax = hasRightAxis
    ? Math.max(
        ...data.flatMap((d) => rightKeys.map((k) => d.values[k] ?? 0)),
        0,
      )
    : 0;

  const leftMax = computeNiceMax(leftRawMax, 4, 4);
  const rightMax = hasRightAxis ? computeNiceMax(rightRawMax, 40, 4) : 1;

  const padL = 36;
  const padR = hasRightAxis ? 44 : 16;
  const padT = 22;
  const padB = 28;
  const plotW = viewBoxW - padL - padR;
  const plotH = viewBoxH - padT - padB;

  const tickRatios = [0, 0.25, 0.5, 0.75, 1];
  const slotW = plotW / Math.max(data.length, 1);
  const groupW = Math.min(64, slotW * 0.72);
  const gapPx = 3;
  const subBarW = Math.max(
    8,
    Math.floor((groupW - gapPx * (series.length - 1)) / series.length),
  );
  const totalGroupW = subBarW * series.length + gapPx * (series.length - 1);

  return (
    <>
      <div className={styles[heightClass]}>
        <svg
          viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}
          className={styles.svgChart}
        >
          {tickRatios.map((r, idx) => {
            const leftVal = Math.round(leftMax * r);
            const rightVal = Math.round(rightMax * r);
            const y = padT + plotH - r * plotH;
            return (
              <g key={`grp-tick-${idx}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  className={styles.chartGridLine}
                />
                <text
                  x={padL - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className={styles.axisText}
                >
                  {leftVal}
                </text>
                {hasRightAxis && (
                  <text
                    x={padL + plotW + 6}
                    y={y + 3.5}
                    textAnchor="start"
                    fontSize="10"
                    fontWeight="600"
                    fill="#059669"
                  >
                    {rightVal}
                    {rightAxisLabelSuffix}
                  </text>
                )}
              </g>
            );
          })}

          {data.map((item, idx) => {
            const slotCx = padL + (idx + 0.5) * slotW;
            const startX = slotCx - totalGroupW / 2;
            const isHov = hovered === idx;
            return (
              <g
                key={item.key}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                style={{ cursor: "pointer" }}
              >
                {isHov && (
                  <rect
                    x={startX - 5}
                    y={padT}
                    width={totalGroupW + 10}
                    height={plotH}
                    rx="7"
                    fill="rgba(148, 163, 184, 0.14)"
                  />
                )}
                {series.map((s, sIdx) => {
                  const val = item.values[s.key] ?? 0;
                  const denom = s.axis === "right" ? rightMax : leftMax;
                  const barH = val > 0 ? Math.max(4, (val / denom) * plotH) : 0;
                  const bx = startX + sIdx * (subBarW + gapPx);
                  const by = padT + plotH - barH;
                  return (
                    <g key={s.key}>
                      <rect
                        x={bx}
                        y={by}
                        width={subBarW}
                        height={barH}
                        rx="4"
                        fill={s.color}
                        fillOpacity={hovered === null || isHov ? 0.94 : 0.45}
                        className={styles.barRect}
                      />
                      {val > 0 && (
                        <text
                          x={bx + subBarW / 2}
                          y={Math.max(11, by - 4)}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#334155"
                        >
                          {val}
                          {s.suffix ?? ""}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text
                  x={slotCx}
                  y={padT + plotH + 17}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={isHov ? "#059669" : "#475569"}
                >
                  {item.axisLabel ??
                    (showIndexChips
                      ? `#${idx + 1}`
                      : truncateChartLabel(item.label, 11))}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered !== null && data[hovered] && (
          <div
            className={styles.chartTooltipFloating}
            style={getFloatingTooltipStyle(
              ((padL + (hovered + 0.5) * slotW) / viewBoxW) * 100,
              24,
            )}
          >
            <div className={styles.chartTooltipTitle}>
              {data[hovered].tooltipTitle}
            </div>
            {data[hovered].tooltipLines.map((line, i) => (
              <div
                key={i}
                className={styles.chartTooltipRow}
                style={{ color: line.color ?? "#e2e8f0" }}
              >
                {line.text}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.chartLegendRow}>
        {series.map((s) => (
          <div key={s.key} className={styles.legendItem}>
            <div
              className={styles.legendDot}
              style={{ backgroundColor: s.color }}
            />
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {showIndexChips && (
        <div className={styles.centerKeyChips}>
          {data.map((item, idx) => (
            <button
              type="button"
              key={`chip-${item.key}`}
              className={`${styles.centerKeyChip} ${hovered === idx ? styles.centerKeyChipActive : ""}`}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              title={item.tooltipTitle}
            >
              <span className={styles.centerKeyIndex}>#{idx + 1}</span>
              <span className={styles.centerKeyName}>{item.label}</span>
              {item.chipSub && (
                <span style={{ color: "#64748b", fontWeight: 600 }}>
                  · {item.chipSub}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

// ==================== PIE CHART ====================

export interface PieDatum {
  key: string;
  label: string;
  value: number;
  color: string;
}

export function PieChart({
  data,
  emptyText,
}: {
  data: PieDatum[];
  emptyText: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const nonZero = data.filter((d) => d.value > 0);
  const total = data.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) {
    return <div className={styles.emptyChartHint}>{emptyText}</div>;
  }

  const size = 190;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 68;
  const strokeW = 22;
  const circumference = 2 * Math.PI * radius;
  const desiredGap = nonZero.length > 1 ? 4 : 0;
  const capOffset = strokeW / 2;
  const subtractLen = nonZero.length > 1 ? strokeW + desiredGap : 0;

  const slices = data.map((item, idx) => {
    const prevSum = data
      .slice(0, idx)
      .reduce((sum, prev) => sum + prev.value, 0);
    const pct = total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0;
    const rawLen = total > 0 ? (item.value / total) * circumference : 0;
    const arcLen =
      item.value > 0 ? Math.max(0.5, rawLen - subtractLen) : 0;
    const strokeDasharray = `${arcLen} ${circumference}`;
    const startPos = (prevSum / total) * circumference;
    const strokeDashoffset =
      nonZero.length > 1
        ? -(startPos + capOffset + desiredGap / 2)
        : 0;
    return { ...item, idx, pct, strokeDasharray, strokeDashoffset };
  });

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className={styles.donutContainer}>
      <div className={styles.donutSvgWrapper}>
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className={`${styles.donutSvg} ${styles.donutSvgAnimate}`}
        >
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth={strokeW}
          />
          {slices.map((s) => {
            if (s.value <= 0) return null;
            const isHov = hoveredIdx === s.idx;
            const curStroke = isHov ? strokeW + 3 : strokeW;
            return (
              <g key={s.key}>
                {nonZero.length > 1 && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill="transparent"
                    stroke="#ffffff"
                    strokeWidth={curStroke + 5}
                    strokeLinecap="round"
                    strokeDasharray={s.strokeDasharray}
                    strokeDashoffset={s.strokeDashoffset}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="transparent"
                  stroke={s.color}
                  strokeWidth={curStroke}
                  strokeLinecap="round"
                  strokeDasharray={s.strokeDasharray}
                  strokeDashoffset={s.strokeDashoffset}
                  className={styles.donutSegment}
                  style={{
                    opacity: hoveredIdx === null || isHov ? 1 : 0.45,
                  }}
                  onMouseEnter={() => setHoveredIdx(s.idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            );
          })}
        </svg>

        <div className={styles.donutCenterText}>
          <span
            style={{
              fontSize: "26px",
              fontWeight: 700,
              color: "#0f172a",
              lineHeight: 1.1,
            }}
          >
            {activeSlice ? activeSlice.value : total}
          </span>
          <span
            style={{
              fontSize: "11px",
              color: "#94a3b8",
              fontWeight: 500,
              marginTop: "2px",
            }}
          >
            {activeSlice ? activeSlice.label : "Total"}
          </span>
        </div>
      </div>

      <div className={styles.donutLegendList}>
        {slices.map((s) => {
          const isHov = hoveredIdx === s.idx;
          return (
            <div
              key={s.key}
              className={`${styles.donutLegendRow} ${isHov ? styles.donutLegendRowActive : ""}`}
              onMouseEnter={() => setHoveredIdx(s.idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ padding: "7px 10px" }}
            >
              <div className={styles.donutLegendLeft}>
                <div
                  style={{
                    width: "9px",
                    height: "9px",
                    borderRadius: "50%",
                    backgroundColor: s.color,
                    flexShrink: 0,
                  }}
                />
                <span className={styles.donutLegendName}>{s.label}</span>
              </div>
              <div className={styles.donutLegendStats}>
                <span className={styles.donutLegendAmount}>{s.pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
