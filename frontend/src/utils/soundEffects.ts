/** Web Audio API & uploaded audio feedback helpers. */

let sharedAudioCtx: AudioContext | null = null;
let cachedCorrectAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playSynthNotes(notes: number[], type: OscillatorType, stepSec: number, durationSec: number, peakGain: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + idx * stepSec);

    gain.gain.setValueAtTime(0.001, now + idx * stepSec);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + idx * stepSec + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * stepSec + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * stepSec);
    osc.stop(now + idx * stepSec + durationSec + 0.02);
  });
}

/** Pleasant welcoming chime when a user successfully logs in. */
export function playLoginSuccessSound(): void {
  try {
    playSynthNotes([523.25, 659.25, 783.99, 1046.5], "sine", 0.075, 0.28, 0.14);
  } catch {
    // Ignore audio errors in restricted browsers
  }
}

/** Plays the uploaded correct-answer sound effect, falling back to a Web Audio chime. */
export function playCorrectSound(): void {
  try {
    if (typeof Audio !== "undefined") {
      if (!cachedCorrectAudio) {
        cachedCorrectAudio = new Audio("/sounds/correct-answer.mp3");
        cachedCorrectAudio.preload = "auto";
      }
      cachedCorrectAudio.currentTime = 0;
      cachedCorrectAudio.volume = 0.85;
      const playPromise = cachedCorrectAudio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          playSynthNotes([523.25, 659.25, 783.99], "sine", 0.07, 0.24, 0.18);
        });
      }
      return;
    }
    playSynthNotes([523.25, 659.25, 783.99], "sine", 0.07, 0.24, 0.18);
  } catch {
    // Ignore audio errors in restricted browsers
  }
}

/** Distinct descending low two-tone buzz for a wrong answer. */
export function playWrongSound(): void {
  try {
    playSynthNotes([233.08, 164.81], "triangle", 0.11, 0.2, 0.2);
  } catch {
    // Ignore audio errors in restricted browsers
  }
}
