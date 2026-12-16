"use client";

import React, { useState, useMemo, useEffect } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import Link from "next/link";
config.autoAddCss = false;

import styles from "./team.module.css";
import {
  adminUsersService,
  ApiRequestError,
  emitToast,
  mapEngineerFromApi,
} from "@/lib/api";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { downloadCsvFile } from "@/lib/csvExport";
import type { ModulePermissionLevel } from "@/types/api";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFileExport,
  faMagnifyingGlass,
  faChevronDown,
} from "@fortawesome/free-solid-svg-icons";

export interface Engineer {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  region: string;
  email: string;
  phone: string;
  jobTitle: string;
  status: "Active" | "Inactive" | "Pending";
  performance: "Top performance" | "Average" | "Under review";
  notes?: string;
  password?: string;
  permissions?: {
    modules: Record<string, ModulePermissionLevel>;
    can_mark_installments_paid: boolean;
  };
}

export default function TeamPage() {
  const [engineers, setEngineers] = useState<Engineer[]>([]);
  const { exporting, startExport } = useAsyncExport();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [perfFilter, setPerfFilter] = useState("all");

  useEffect(() => {
    let active = true;
    adminUsersService
      .list({ per_page: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setEngineers(
          rows.map((u, idx) => mapEngineerFromApi(u as Record<string, unknown>, idx))
        );
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load team."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredEngineers = useMemo(() => {
    return engineers.filter((eng) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        eng.name.toLowerCase().includes(q) ||
        eng.email.toLowerCase().includes(q) ||
        eng.phone.toLowerCase().includes(q) ||
        eng.region.toLowerCase().includes(q);
      const matchStatus = statusFilter === "all" || eng.status === statusFilter;
      const matchPerf = perfFilter === "all" || eng.performance === perfFilter;
      return matchSearch && matchStatus && matchPerf;
    });
  }, [engineers, searchTerm, statusFilter, perfFilter]);

  const handleExport = () => {
    if (!exporting) {
      void startExport(
        () => adminUsersService.export(),
        () =>
          downloadCsvFile(
            `ViewTec_Team_Export_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Name", "Email", "Phone", "Region", "Job Title", "Status", "Performance", "Notes"],
            filteredEngineers.map((eng) => [
              eng.name,
              eng.email,
              eng.phone,
              eng.region,
              eng.jobTitle,
              eng.status,
              eng.performance,
              eng.notes ?? "",
            ])
          )
      );
    }
  };

  return (
    <div className={styles.container}>
      {/* ================= PAGE HEADER ================= */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Team Overview</h1>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.exportBtn}
            onClick={handleExport}
            disabled={exporting}
          >
            <FontAwesomeIcon icon={faFileExport} />
            <span>{exporting ? "Exporting..." : "Export report"}</span>
          </button>
        </div>
      </div>

      {/* ================= FILTER & SEARCH BAR ================= */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          <div className={styles.searchBox}>
            <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search engineers, email..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.filterRight}>
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Pending">Pending</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={perfFilter}
              onChange={(e) => setPerfFilter(e.target.value)}
            >
              <option value="all">Top performance</option>
              <option value="Top performance">Top performance only</option>
              <option value="Average">Average</option>
              <option value="Under review">Under review</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>
        </div>
      </div>

      {/* ================= ENGINEERS TABLE CARD ================= */}
      <div className={styles.tableCard}>
        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead className={styles.thead}>
              <tr>
                <th className={styles.th} style={{ width: "32%" }}>
                  ENGINEER
                </th>
                <th className={styles.th} style={{ width: "34%" }}>
                  EMAIL
                </th>
                <th className={styles.th} style={{ width: "20%" }}>
                  PHONE
                </th>
                <th className={`${styles.th} ${styles.thActions}`} style={{ width: "14%" }}>
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredEngineers.map((eng) => (
                <tr key={eng.id} className={styles.tr}>
                  <td className={styles.td}>
                    <div className={styles.engineerCell}>
                      <div className={styles.avatarCircle} style={{ backgroundColor: eng.avatarBg }}>
                        {eng.initials}
                      </div>
                      <div className={styles.engineerMeta}>
                        <span className={styles.engineerName}>{eng.name}</span>
                        <span className={styles.engineerRegion}>{eng.region}</span>
                      </div>
                    </div>
                  </td>

                  <td className={styles.td}>
                    <span className={styles.emailText}>{eng.email}</span>
                  </td>

                  <td className={styles.td}>
                    <span className={styles.phoneText}>{eng.phone}</span>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.actionsCell}>
                      <Link
                        href={`/team/details?id=${eng.id}`}
                        className={styles.actionBtn}
                        title="View profile & schedule"
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.tableFooter}>
          <span>
            Showing {filteredEngineers.length} of {engineers.length} engineers
          </span>
        </div>
      </div>
    </div>
  );
}
