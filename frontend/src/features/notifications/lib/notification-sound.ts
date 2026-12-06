let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  if (!audioContext || audioContext.state === "closed") audioContext = new AudioContextConstructor();
  return audioContext;
}

/** Resume inside a gesture. Never queue old chimes behind autoplay blocking. */
export async function unlockNotificationAudio(): Promise<void> {
  try {
    const context = getAudioContext();
    if (context?.state === "suspended") await context.resume();
  } catch {
    // Retry on the next gesture without interrupting notification delivery.
  }
}

/** Plays only after gesture unlock, without downloading an external media file. */
export function playNotificationSound(): boolean {
  try {
    const context = audioContext;
    if (!context || context.state !== "running") return false;
    const startAt = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.11, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28);
    gain.connect(context.destination);

    let remaining = 2;
    [740, 988].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt + index * 0.09);
      oscillator.connect(gain);
      oscillator.onended = () => {
        oscillator.disconnect();
        if (--remaining === 0) gain.disconnect();
      };
      oscillator.start(startAt + index * 0.09);
      oscillator.stop(startAt + 0.3);
    });
    return true;
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
