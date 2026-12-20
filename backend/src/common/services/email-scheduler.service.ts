import { withAdvisoryLock } from '../utils/advisory-lock';
import { emailsService } from '../../modules/emails/emails.service';

class EmailSchedulerService {
    private interval: ReturnType<typeof setInterval> | null = null;
    private running = false;

    start(intervalMs: number = 60 * 1000) {
        if (this.interval) return;
        this.runCycle();
        this.interval = setInterval(() => {
            void this.runCycle();
        }, intervalMs);
        console.log(`📨 Email scheduler started — checking every ${intervalMs / 1000}s`);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
            console.log('📨 Email scheduler stopped');
        }
    }

    private async runCycle() {
        if (this.running) return;
        this.running = true;
        try {
            // Only one API process sends due drafts at a time (Postgres advisory lock).
            await withAdvisoryLock('email-scheduler', () => emailsService.sendDueScheduledDrafts(), { timeoutMs: 5 * 60 * 1000 });
        } finally {
            this.running = false;
        }
    }
}

export const emailScheduler = new EmailSchedulerService();
