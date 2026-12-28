"use client";

import { useCallback, useState } from "react";

/**
 * Manages mutually exclusive open/close/toggle state for global deck overlays
 * (Quick Search palette and Shortcuts & Gestures help dialog) so modal focus traps never stack.
 */
export function useDeckOverlays() {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  const handleOpenSearch = useCallback(() => {
    // Keep overlays mutually exclusive so focus traps never stack.
    setIsShortcutsOpen(false);
    setIsSearchOpen(true);
  }, []);

  const handleCloseSearch = useCallback(() => setIsSearchOpen(false), []);

  const handleToggleSearch = useCallback(() => {
    setIsShortcutsOpen(false);
    setIsSearchOpen((prev) => !prev);
  }, []);

  const handleOpenShortcuts = useCallback(() => {
    setIsSearchOpen(false);
    setIsShortcutsOpen(true);
  }, []);

  const handleCloseShortcuts = useCallback(() => setIsShortcutsOpen(false), []);

  const handleToggleShortcuts = useCallback(
    () => setIsShortcutsOpen((prev) => !prev),
    [],
  );

  return {
    isSearchOpen,
    isShortcutsOpen,
    handleOpenSearch,
    handleCloseSearch,
    handleToggleSearch,
    handleOpenShortcuts,
    handleCloseShortcuts,
    handleToggleShortcuts,
  };
}
