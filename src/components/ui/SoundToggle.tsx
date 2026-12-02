"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  getServerSoundPreferenceSnapshot,
  getSoundPreferenceSnapshot,
  playSound,
  subscribeSoundPreference,
  toggleSoundPreference,
} from "@/lib/sound";

/**
 * Toggles tactile Web Audio sound effects and persists the mute preference.
 */
export function SoundToggle() {
  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19 set-state-in-effect.
  const preference = useSyncExternalStore(
    subscribeSoundPreference,
    getSoundPreferenceSnapshot,
    getServerSoundPreferenceSnapshot,
  );

  const isMuted = preference === "muted";

  const handleToggle = () => {
    const next = toggleSoundPreference();
    // Play a confirmation tick only when unmuting so muting stays silent.
    if (next === "enabled") {
      playSound("tick");
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleToggle}
      aria-pressed={isMuted}
      aria-label={isMuted ? "Unmute sound effects" : "Mute sound effects"}
      title={isMuted ? "Unmute sound effects (M)" : "Mute sound effects (M)"}
      className="h-8 w-8 p-0"
    >
      {isMuted ? (
        <VolumeX className="h-4 w-4 text-muted-foreground" />
      ) : (
        <Volume2 className="h-4 w-4" />
      )}
    </Button>
  );
}
