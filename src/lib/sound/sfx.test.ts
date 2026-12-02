import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  playSound,
  resetAudioContext,
  resetSoundPreferenceCache,
  saveSoundPreference,
} from "@/lib/sound";

interface MockAudioParam {
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

function createMockAudioParam(): MockAudioParam {
  return {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

interface MockOscillator {
  type: OscillatorType;
  frequency: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockBufferSource {
  buffer: { getChannelData: (channel: number) => Float32Array } | null;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockBiquadFilter {
  type: BiquadFilterType;
  frequency: MockAudioParam;
  Q: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
}

interface MockGain {
  gain: MockAudioParam;
  connect: ReturnType<typeof vi.fn>;
}

function createAudioContextHarness(initialState: AudioContextState = "running") {
  const oscillators: MockOscillator[] = [];
  const bufferSources: MockBufferSource[] = [];
  const filters: MockBiquadFilter[] = [];
  const gains: MockGain[] = [];
  const constructorSpy = vi.fn();
  const resumeSpy = vi.fn(() => Promise.resolve());

  class FakeAudioContext {
    state: AudioContextState = initialState;
    currentTime = 1.5;
    sampleRate = 44100;
    destination = {};
    resume = resumeSpy;

    constructor() {
      constructorSpy();
    }

    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return {
        getChannelData: () => data,
      };
    }

    createBufferSource(): MockBufferSource {
      const source: MockBufferSource = {
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(source);
      return source;
    }

    createBiquadFilter(): MockBiquadFilter {
      const filter: MockBiquadFilter = {
        type: "lowpass",
        frequency: createMockAudioParam(),
        Q: createMockAudioParam(),
        connect: vi.fn(),
      };
      filters.push(filter);
      return filter;
    }

    createGain(): MockGain {
      const gain: MockGain = {
        gain: createMockAudioParam(),
        connect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }

    createOscillator(): MockOscillator {
      const osc: MockOscillator = {
        type: "sine",
        frequency: createMockAudioParam(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }
  }

  return {
    FakeAudioContext,
    oscillators,
    bufferSources,
    filters,
    gains,
    constructorSpy,
    resumeSpy,
  };
}

function clearWindowAudioContexts() {
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    writable: true,
    value: undefined,
  });
  Object.defineProperty(window, "webkitAudioContext", {
    configurable: true,
    writable: true,
    value: undefined,
  });
}

describe("tactile Web Audio synthesis (sfx)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundPreferenceCache();
    resetAudioContext();
    clearWindowAudioContexts();
  });

  afterEach(() => {
    resetAudioContext();
    clearWindowAudioContexts();
  });

  it("is a safe no-op when AudioContext is unavailable in jsdom", () => {
    expect(() => {
      playSound("flip");
      playSound("master");
      playSound("review");
      playSound("tick");
    }).not.toThrow();
  });

  it("does not initialize AudioContext or synthesize audio when muted", () => {
    const harness = createAudioContextHarness();
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: harness.FakeAudioContext,
    });

    saveSoundPreference("muted");
    playSound("flip");
    playSound("master");
    playSound("review");
    playSound("tick");

    expect(harness.constructorSpy).not.toHaveBeenCalled();
    expect(harness.oscillators).toHaveLength(0);
    expect(harness.bufferSources).toHaveLength(0);
  });

  it("lazily initializes a shared AudioContext and synthesizes flip, master, review, and tick", () => {
    const harness = createAudioContextHarness();
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: harness.FakeAudioContext,
    });

    // 1. Flip -> noise buffer + bandpass filter
    playSound("flip");
    expect(harness.constructorSpy).toHaveBeenCalledTimes(1);
    expect(harness.bufferSources).toHaveLength(1);
    expect(harness.filters).toHaveLength(1);
    expect(harness.filters[0]?.type).toBe("bandpass");
    expect(harness.bufferSources[0]?.start).toHaveBeenCalledWith(1.5);
    expect(harness.bufferSources[0]?.stop).toHaveBeenCalledOnce();

    // 2. Master -> warm rising two-note sine chime (523.25 Hz -> 783.99 Hz), reuses context
    playSound("master");
    expect(harness.constructorSpy).toHaveBeenCalledTimes(1);
    expect(harness.oscillators).toHaveLength(2);
    expect(harness.oscillators[0]?.type).toBe("sine");
    expect(harness.oscillators[0]?.frequency.setValueAtTime).toHaveBeenCalledWith(
      523.25,
      1.5,
    );
    expect(harness.oscillators[1]?.frequency.setValueAtTime).toHaveBeenCalledWith(
      783.99,
      1.5 + 0.055,
    );

    // 3. Review -> soft low descending sine thud (175 Hz -> 85 Hz)
    playSound("review");
    expect(harness.oscillators).toHaveLength(3);
    expect(harness.oscillators[2]?.type).toBe("sine");
    expect(harness.oscillators[2]?.frequency.setValueAtTime).toHaveBeenCalledWith(
      175,
      1.5,
    );
    expect(
      harness.oscillators[2]?.frequency.exponentialRampToValueAtTime,
    ).toHaveBeenCalledWith(85, 1.5 + 0.11);

    // 4. Tick -> crisp triangle tick (980 Hz -> 620 Hz)
    playSound("tick");
    expect(harness.oscillators).toHaveLength(4);
    expect(harness.oscillators[3]?.type).toBe("triangle");
    expect(harness.oscillators[3]?.frequency.setValueAtTime).toHaveBeenCalledWith(
      980,
      1.5,
    );
  });

  it("falls back to webkitAudioContext and resumes a suspended context safely", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const harness = createAudioContextHarness("suspended");
    harness.resumeSpy.mockImplementationOnce(() =>
      Promise.reject(new Error("Autoplay blocked")),
    );

    Object.defineProperty(window, "webkitAudioContext", {
      configurable: true,
      writable: true,
      value: harness.FakeAudioContext,
    });

    expect(() => playSound("tick")).not.toThrow();
    expect(harness.constructorSpy).toHaveBeenCalledTimes(1);
    expect(harness.resumeSpy).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    expect(warnSpy).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });

  it("handles AudioContext construction errors gracefully without throwing", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    class ThrowingAudioContext {
      constructor() {
        throw new Error("Hardware unavailable");
      }
    }

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: ThrowingAudioContext,
    });

    expect(() => playSound("master")).not.toThrow();
    expect(warnSpy).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });
});
