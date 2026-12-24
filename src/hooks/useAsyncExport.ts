"use client";

import { useCallback, useRef, useState } from "react";
import { apiClient, ApiRequestError, emitToast, exportsService } from "@/lib/api";
import type { AsyncJobCreated, DataResponse } from "@/types/api";

const MAX_POLL_ATTEMPTS = 10;

async function downloadFromBackend(downloadUrl: string, fallbackName: string) {
  const url = exportsService.resolveDownloadUrl(downloadUrl);
  const res = await apiClient.get<Blob>(url, { responseType: "blob" });
  const disposition = String(res.headers?.["content-disposition"] ?? "");
  const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  const filename = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;

  const contentType = String(
    res.headers?.["content-type"] ?? res.data?.type ?? ""
  ).toLowerCase();
  const isCsv =
    filename.toLowerCase().endsWith(".csv") ||
    contentType.includes("csv") ||
    contentType.startsWith("text/");

  let finalBlob: Blob = res.data;
  if (isCsv) {
    const rawText = await res.data.text();
    const cleanText = rawText.replace(/^\uFEFF/, "");
    finalBlob = new Blob([`\uFEFF${cleanText}`], {
      type: "text/csv;charset=utf-8;",
    });
  }

  const blobUrl = URL.createObjectURL(finalBlob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export function useAsyncExport() {
  const [exporting, setExporting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setExporting(false);
  }, []);

  const startExport = useCallback(
    async (
      trigger: () => Promise<DataResponse<AsyncJobCreated>>,
      fallbackCsv?: () => void
    ) => {
      cancel();
      setExporting(true);

      const runFallbackOrError = (errMsg: string) => {
        setExporting(false);
        if (fallbackCsv) {
          fallbackCsv();
          emitToast("success", "Export downloaded.");
          return;
        }
        emitToast("error", errMsg);
      };

      try {
        const res = await trigger();
        const jobData = res.data as unknown as Record<string, unknown>;
        const jobId = String(jobData?.id ?? "");
        const initialStatus = String(jobData?.status ?? "");
        const initialUrl = jobData?.download_path
          ? String(jobData.download_path)
          : jobData?.download_url
            ? String(jobData.download_url)
            : "";

        if (initialStatus === "completed" && initialUrl) {
          await downloadFromBackend(
            initialUrl,
            `export_${new Date().toISOString().slice(0, 10)}.csv`
          );
          setExporting(false);
          emitToast("success", "Export downloaded.");
          return;
        }

        if (!jobId) {
          runFallbackOrError("Failed to start export.");
          return;
        }

        let attempts = 0;
        const poll = async () => {
          attempts += 1;
          try {
            const statusRes = await exportsService.getStatus(jobId);
            const job = statusRes.data;

            const readyTarget = job.download_path ?? job.download_url;
            if (job.status === "completed" && readyTarget) {
              await downloadFromBackend(
                readyTarget,
                `export_${jobId}_${new Date().toISOString().slice(0, 10)}.csv`
              );
              setExporting(false);
              emitToast("success", "Export downloaded.");
              return;
            }

            if (job.status === "failed") {
              runFallbackOrError(job.error || "Export failed.");
              return;
            }

            if (attempts >= MAX_POLL_ATTEMPTS) {
              runFallbackOrError("Export timed out on server.");
              return;
            }

            timerRef.current = setTimeout(() => {
              void poll();
            }, 1500);
          } catch (err) {
            const msg =
              err instanceof ApiRequestError ? err.message : "Export polling failed.";
            runFallbackOrError(msg);
          }
        };

        timerRef.current = setTimeout(() => {
          void poll();
        }, 1200);
      } catch (err) {
        const msg =
          err instanceof ApiRequestError ? err.message : "Failed to start export.";
        runFallbackOrError(msg);
      }
    },
    [cancel]
  );

  return { exporting, startExport, cancel };
}
