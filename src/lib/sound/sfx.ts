import { isSoundMuted } from "@/lib/sound/storage";

/**
 * Supported synthesized tactile sound effects for study-deck interactions.
 */
export type SoundEffect = "flip" | "master" | "review" | "tick";

type AudioContextConstructor = typeof AudioContext;

interface WebkitWindow extends Window {
  webkitAudioContext?: AudioContextConstructor;
}

// Reuse a single AudioContext across interactions to avoid hitting browser hardware context limits.
let sharedContext: AudioContext | null = null;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  if (typeof window.AudioContext === "function") {
    return window.AudioContext;
  }
  // Support older Safari builds that only expose prefixed webkitAudioContext.
  const webkitWindow: WebkitWindow = window;
  if (typeof webkitWindow.webkitAudioContext === "function") {
    return webkitWindow.webkitAudioContext;
  }
  return null;
}

function getAudioContext(): AudioContext | null {
  if (sharedContext && sharedContext.state !== "closed") {
    return sharedContext;
  }
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    return null;
  }
  try {
    sharedContext = new AudioCtx();
    return sharedContext;
  } catch (error) {
    console.warn("Failed to initialize Web AudioContext.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

function synthesizeFlip(ctx: AudioContext, now: number): void {
  const duration = 0.055;
  const sampleRate = ctx.sampleRate || 44100;
  const frameCount = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const channel = buffer.getChannelData(0);

  for (let i = 0; i < frameCount; i += 1) {
    const progress = i / frameCount;
    const envelope = Math.sin(Math.PI * progress);
    channel[i] = (Math.random() * 2 - 1) * envelope;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(900, now + duration);
  filter.Q.setValueAtTime(1.2, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  source.start(now);
  source.stop(now + duration + 0.01);
}

function synthesizeMaster(ctx: AudioContext, now: number): void {
  const notes = [
    { freq: 523.25, start: now, duration: 0.16, peak: 0.08 },
    { freq: 783.99, start: now + 0.055, duration: 0.22, peak: 0.09 },
  ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq, note.start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, note.start);
    gain.gain.linearRampToValueAtTime(note.peak, note.start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, note.start + note.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(note.start);
    osc.stop(note.start + note.duration + 0.01);
  }
}

function synthesizeReview(ctx: AudioContext, now: number): void {
  const duration = 0.13;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(175, now);
  osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

function synthesizeTick(ctx: AudioContext, now: number): void {
  const duration = 0.035;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(980, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.03);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.07, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.005);
}

/**
 * Plays a subtle synthesized tactile Web Audio sound effect.
 * Safe no-op when muted, during SSR, or when Web Audio API is unavailable.
 */
export function playSound(effect: SoundEffect): void {
  if (isSoundMuted()) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  try {
    // Browsers start AudioContext suspended until triggered by a user gesture.
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      void ctx.resume().catch((error: unknown) => {
        console.warn("Failed to resume Web AudioContext.", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }

    const now = ctx.currentTime;
    switch (effect) {
      case "flip":
        synthesizeFlip(ctx, now);
        break;
      case "master":
        synthesizeMaster(ctx, now);
        break;
      case "review":
        synthesizeReview(ctx, now);
        break;
      case "tick":
        synthesizeTick(ctx, now);
        break;
    }
  } catch (error) {
    console.warn("Failed to synthesize tactile sound effect.", {
      effect,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Clears the cached AudioContext reference (useful for isolated tests).
 */
export function resetAudioContext(): void {
  sharedContext = null;
}
