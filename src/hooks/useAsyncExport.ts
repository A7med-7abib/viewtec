"use client";

import { useCallback, useRef, useState } from "react";
import { ApiRequestError, emitToast, exportsService } from "@/lib/api";
import type { AsyncJobCreated, DataResponse } from "@/types/api";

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
    async (trigger: () => Promise<DataResponse<AsyncJobCreated>>) => {
      cancel();
      setExporting(true);
      try {
        const res = await trigger();
        const jobId = res.data.id;

        const poll = async () => {
          try {
            const statusRes = await exportsService.getStatus(jobId);
            const job = statusRes.data;

            if (job.status === "completed" && job.download_url) {
              setExporting(false);
              const url = exportsService.resolveDownloadUrl(job.download_url);
              window.open(url, "_blank", "noopener,noreferrer");
              emitToast("success", "Export ready for download.");
              return;
            }

            if (job.status === "failed") {
              setExporting(false);
              emitToast("error", job.error || "Export failed.");
              return;
            }

            timerRef.current = setTimeout(() => {
              void poll();
            }, 2000);
          } catch (err) {
            setExporting(false);
            const msg =
              err instanceof ApiRequestError ? err.message : "Export polling failed.";
            emitToast("error", msg);
          }
        };

        timerRef.current = setTimeout(() => {
          void poll();
        }, 2000);
      } catch (err) {
        setExporting(false);
        const msg =
          err instanceof ApiRequestError ? err.message : "Failed to start export.";
        emitToast("error", msg);
      }
    },
    [cancel]
  );

  return { exporting, startExport, cancel };
}
