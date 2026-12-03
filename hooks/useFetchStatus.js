"use client";

import { useState, useEffect, useCallback, useRef } from "react";

/**
 * Shared fetch lifecycle hook with anti-flicker skeleton timing (200ms delay, 400ms min hold)
 * and distinct initial-load vs background-refresh states.
 */
export function useFetchStatus(fetcher, deps = [], { immediate = true } = {}) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(immediate ? "loading" : "ready"); // "loading" | "error" | "ready"
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [error, setError] = useState(null);

  const hasDataRef = useRef(false);
  const skeletonShownAtRef = useRef(0);
  const delayTimerRef = useRef(null);
  const holdTimerRef = useRef(null);
  const abortRef = useRef(null);

  const clearTimers = () => {
    if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  };

  const execute = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    clearTimers();
    setError(null);

    if (!hasDataRef.current) {
      setStatus("loading");
      delayTimerRef.current = setTimeout(() => {
        skeletonShownAtRef.current = Date.now();
        setShowSkeleton(true);
      }, 200);
    } else {
      setIsRefreshing(true);
    }

    try {
      const result = await fetcher(controller.signal);
      if (controller.signal.aborted) return;

      hasDataRef.current = true;
      setData(result);

      const finish = () => {
        setShowSkeleton(false);
        setStatus("ready");
        setIsRefreshing(false);
      };

      if (skeletonShownAtRef.current > 0) {
        const elapsed = Date.now() - skeletonShownAtRef.current;
        const remaining = Math.max(0, 400 - elapsed);
        if (remaining > 0) {
          holdTimerRef.current = setTimeout(() => {
            skeletonShownAtRef.current = 0;
            finish();
          }, remaining);
          return;
        }
        skeletonShownAtRef.current = 0;
      }
      clearTimers();
      finish();
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted) return;
      clearTimers();
      skeletonShownAtRef.current = 0;
      setShowSkeleton(false);
      setIsRefreshing(false);
      setError(err?.message || "Failed to load data");
      setStatus("error");
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (immediate) execute();
    return () => {
      clearTimers();
      if (abortRef.current) abortRef.current.abort();
    };
  }, [execute, immediate]);

  return {
    data,
    setData,
    status,
    error,
    isInitialLoading: status === "loading",
    showSkeleton: status === "loading" && showSkeleton,
    isRefreshing,
    refetch: execute,
  };
}

/**
 * Prevents rapid double-submits using a synchronous ref lock.
 */
export function useSubmitLock() {
  const lockRef = useRef(false);
  const [isLocked, setIsLocked] = useState(false);

  const runLocked = useCallback(async (fn) => {
    if (lockRef.current) return undefined;
    lockRef.current = true;
    setIsLocked(true);
    try {
      return await fn();
    } finally {
      lockRef.current = false;
      setIsLocked(false);
    }
  }, []);

  return [isLocked, runLocked];
}
