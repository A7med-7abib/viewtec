"use client";

import { useEffect, useRef } from "react";
import { subscribeToWorkspaceDataChanged } from "@/lib/realtime";

export function useRealtimeRefresh(
  entities: string[],
  onRefresh: () => void,
  debounceMs = 300
): void {
  const onRefreshRef = useRef(onRefresh);
  const entitiesKey = entities.join(",");

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  });

  useEffect(() => {
    const allowed = new Set(entitiesKey.split(",").filter(Boolean));
    let timer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = subscribeToWorkspaceDataChanged((event) => {
      if (!allowed.has(event.entity)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onRefreshRef.current();
      }, debounceMs);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [entitiesKey, debounceMs]);
}
