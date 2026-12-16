"use client";

import { useCallback, useState } from "react";
import type { SessionCompleteReason, SessionTriageMap } from "./constants";
import { buildSessionSummary } from "./sessionSummary";

/**
 * Manages per-pass triage records and end-of-session completion summary state.
 */
export function useDeckSession(
  setSessionOrderIds: (ids: readonly string[] | null) => void,
) {
  const [sessionTriage, setSessionTriage] = useState<SessionTriageMap>({});
  const [sessionCompleteReason, setSessionCompleteReason] =
    useState<SessionCompleteReason | null>(null);

  const isSessionComplete = sessionCompleteReason !== null;
  const sessionSummary = sessionCompleteReason
    ? buildSessionSummary(sessionTriage, sessionCompleteReason)
    : null;

  const resetSession = useCallback(() => {
    setSessionTriage({});
    setSessionCompleteReason(null);
    // Unlock session order so the new pass re-prioritizes cards from live progress.
    setSessionOrderIds(null);
  }, [setSessionOrderIds]);

  const clearSessionState = useCallback(() => {
    setSessionTriage({});
    setSessionCompleteReason(null);
  }, []);

  const restoreSession = useCallback((triage: SessionTriageMap) => {
    setSessionTriage(triage);
    setSessionCompleteReason(null);
  }, []);

  return {
    sessionTriage,
    sessionCompleteReason,
    isSessionComplete,
    sessionSummary,
    setSessionTriage,
    setSessionCompleteReason,
    resetSession,
    clearSessionState,
    restoreSession,
  };
}
