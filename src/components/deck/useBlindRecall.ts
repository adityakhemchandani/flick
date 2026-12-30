"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  getBlindRecallSnapshot,
  getServerBlindRecallSnapshot,
  subscribeBlindRecall,
  toggleBlindRecall,
} from "@/lib/recall/storage";
import { playSound } from "@/lib/sound";

/**
 * Blind recall preference state and toggle callback returned by `useBlindRecall`.
 */
export interface UseBlindRecallResult {
  blindRecall: boolean;
  handleToggleBlindRecall: () => void;
}

/**
 * Subscribes to the local-first Blind recall store via `useSyncExternalStore`
 * so SSR and initial client hydration deterministically default to `false`.
 */
export function useBlindRecall(): UseBlindRecallResult {
  // useSyncExternalStore keeps SSR hydration deterministic (false) and avoids
  // React 19 set-state-in-effect warnings when reading persisted localStorage data.
  const blindRecall = useSyncExternalStore(
    subscribeBlindRecall,
    getBlindRecallSnapshot,
    getServerBlindRecallSnapshot,
  );

  const handleToggleBlindRecall = useCallback(() => {
    toggleBlindRecall();
    playSound("tick");
  }, []);

  return {
    blindRecall,
    handleToggleBlindRecall,
  };
}
