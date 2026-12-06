/**
 * Live change stream. The roofing backend has no `/live/stream` endpoint yet,
 * so this is a no-op: the shell falls back to polling its badge counts every
 * minute. Same API as the Sales CRM's live-events module, so the shell code is
 * unchanged when a stream is added.
 */
export function isLiveConnected(): boolean {
  return false;
}

/** Starts the stream; returns a function that stops it. */
export function startLiveEvents(): () => void {
  return () => undefined;
}

export function restartLiveEvents(): void {
  /* no stream to restart */
}
