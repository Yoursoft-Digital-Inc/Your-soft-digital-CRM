export interface MonitoredSession {
  active: boolean;
  warning: boolean;
  logoutAt: string | null;
  expiresAt?: string | null;
}

interface SessionMonitorOptions<T extends MonitoredSession> {
  token: string;
  currentToken: () => string | null;
  now: () => number;
  readStatus: () => Promise<T>;
  renewActivity: () => Promise<{ expiresAt: string }>;
  onStatus: (status: T) => void;
  onLocked: (locked: boolean) => void;
  onLogout: () => void;
}

/** How often a visible tab asks the server whether its session is still live.
 * Every API request is checked server-side anyway; this only drives the warning. */
const SESSION_CHECK_INTERVAL_MS = 30_000;

/** The server owns the shared deadline; a stale tab may check it, never end it locally. */
export class SessionMonitor<T extends MonitoredSession> {
  private expiresAt: number | null = null;
  private logoutAt: number | null = null;
  private nextCheckAt = 0;
  private nextActivityAt = 0;
  private revision = 0;
  private stopped = false;
  private checking: Promise<void> | null = null;
  private renewing: Promise<void> | null = null;

  constructor(private readonly options: SessionMonitorOptions<T>) {}

  private current() {
    return !this.stopped && this.options.currentToken() === this.options.token;
  }

  private expired() {
    return (this.expiresAt !== null && this.options.now() >= this.expiresAt)
      || (this.logoutAt !== null && this.options.now() >= this.logoutAt);
  }

  private setExpiry(value?: string | null) {
    const timestamp = value ? Date.parse(value) : NaN;
    if (Number.isFinite(timestamp)) this.expiresAt = timestamp;
  }

  async check(): Promise<void> {
    if (!this.current()) return;
    if (this.renewing) await this.renewing;
    if (!this.current()) return;
    if (this.checking) return this.checking;
    const revision = this.revision;
    this.nextCheckAt = this.options.now() + SESSION_CHECK_INTERVAL_MS;
    if (this.expired()) this.options.onLocked(true);
    this.checking = (async () => {
      try {
        const status = await this.options.readStatus();
        if (!this.current() || revision !== this.revision) return;
        this.setExpiry(status.expiresAt);
        const logoutAt = status.warning && status.logoutAt ? Date.parse(status.logoutAt) : NaN;
        this.logoutAt = Number.isFinite(logoutAt) ? logoutAt : null;
        this.options.onStatus(status);
        if (!status.active) this.options.onLogout();
        else this.options.onLocked(false);
      } catch (error) {
        if (!this.current() || revision !== this.revision) return;
        if ((error as { response?: { status?: number } })?.response?.status === 401) this.options.onLogout();
        else if (this.expired()) this.options.onLocked(true);
      } finally {
        this.checking = null;
      }
    })();
    return this.checking;
  }

  async activity(): Promise<void> {
    if (!this.current() || this.renewing || this.options.now() < this.nextActivityAt) return;
    this.nextActivityAt = this.options.now() + 30_000;
    ++this.revision;
    this.renewing = (async () => {
      try {
        const status = await this.options.renewActivity();
        if (!this.current()) return;
        this.setExpiry(status.expiresAt);
        this.options.onLocked(false);
      } catch (error) {
        if (!this.current()) return;
        if ((error as { response?: { status?: number } })?.response?.status === 401) this.options.onLogout();
        else {
          this.nextActivityAt = this.options.now() + 5000;
          if (this.expired()) this.options.onLocked(true);
        }
      } finally {
        this.renewing = null;
      }
    })();
    return this.renewing;
  }

  async tick(visible: boolean): Promise<void> {
    if ((visible || this.expired()) && this.options.now() >= this.nextCheckAt) await this.check();
  }

  stop() { this.stopped = true; }
}
