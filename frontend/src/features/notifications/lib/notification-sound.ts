let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

/** Plays a short in-app notification chime without downloading an external media file. */
export function playNotificationSound(): void {
  try {
    const context = getAudioContext();
    if (!context) return;

    if (context.state === "suspended") {
      void context.resume();
    }

    const startAt = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.11, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.28);
    gain.connect(context.destination);

    [740, 988].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt + index * 0.09);
      oscillator.connect(gain);
      oscillator.start(startAt + index * 0.09);
      oscillator.stop(startAt + 0.3);
    });
  } catch {
    // Browsers may block audio until a user gesture. Notifications still arrive normally.
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
