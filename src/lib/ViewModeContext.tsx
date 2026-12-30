import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type AppViewMode = 'mobile' | 'pc';

export interface ViewModeContextValue {
  viewMode: AppViewMode;
  isPcView: boolean;
  setViewMode: (mode: AppViewMode) => void;
  toggleViewMode: () => void;
  hasAcknowledgedPosterReminder: (projectId: string) => boolean;
  acknowledgePosterReminder: (projectId: string) => void;
  clearPosterReminder: (projectId: string) => void;
}

const VIEW_MODE_STORAGE_KEY = 'pdfly-view-mode';

function readInitialViewMode(): AppViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (saved === 'pc' || saved === 'mobile') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    return 'pc';
  }
  return 'mobile';
}

const ViewModeContext = createContext<ViewModeContextValue>({
  viewMode: 'mobile',
  isPcView: false,
  setViewMode: () => {},
  toggleViewMode: () => {},
  hasAcknowledgedPosterReminder: () => false,
  acknowledgePosterReminder: () => {},
  clearPosterReminder: () => {},
});

export function ViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewModeState] = useState<AppViewMode>(() => readInitialViewMode());
  const acknowledgedRef = useRef<Set<string>>(new Set());

  const setViewMode = useCallback((mode: AppViewMode) => {
    setViewModeState(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleViewMode = useCallback(() => {
    setViewModeState((prev) => {
      const next: AppViewMode = prev === 'pc' ? 'mobile' : 'pc';
      try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const hasAcknowledgedPosterReminder = useCallback((projectId: string) => {
    if (!projectId) return false;
    return acknowledgedRef.current.has(projectId);
  }, []);

  const acknowledgePosterReminder = useCallback((projectId: string) => {
    if (!projectId) return;
    acknowledgedRef.current.add(projectId);
  }, []);

  const clearPosterReminder = useCallback((projectId: string) => {
    if (!projectId) return;
    acknowledgedRef.current.delete(projectId);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('pdfly-pc-mode', viewMode === 'pc');
    root.dataset.viewMode = viewMode;
  }, [viewMode]);

  const value = useMemo<ViewModeContextValue>(
    () => ({
      viewMode,
      isPcView: viewMode === 'pc',
      setViewMode,
      toggleViewMode,
      hasAcknowledgedPosterReminder,
      acknowledgePosterReminder,
      clearPosterReminder,
    }),
    [
      viewMode,
      setViewMode,
      toggleViewMode,
      hasAcknowledgedPosterReminder,
      acknowledgePosterReminder,
      clearPosterReminder,
    ]
  );

  return <ViewModeContext.Provider value={value}>{children}</ViewModeContext.Provider>;
}

export function useViewMode(): ViewModeContextValue {
  return useContext(ViewModeContext);
}
