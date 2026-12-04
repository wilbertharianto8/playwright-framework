import type { Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';

/**
 * Sends live progress (X of Y finished, which test is running) to the runner page.
 * Only active in CI when PROGRESS_URL and PROGRESS_TOKEN are set; never fails the run.
 */
export default class ProgressReporter implements Reporter {
  private readonly url = process.env.PROGRESS_URL;
  private readonly token = process.env.PROGRESS_TOKEN;
  private readonly runId = process.env.GITHUB_RUN_ID;
  private total = 0;
  private done = 0;
  private passed = 0;
  private failed = 0;
  private running = new Map<string, string>();
  private queue: Promise<void> = Promise.resolve();

  private get enabled() {
    return !!(this.url && this.token && this.runId);
  }

  onBegin(_config: unknown, suite: Suite) {
    this.total = suite.allTests().length;
    this.send();
  }

  onTestBegin(test: TestCase) {
    this.running.set(test.id, test.title.replace(/\s@\w+/g, '').trim());
    this.send();
  }

  onTestEnd(test: TestCase, result: TestResult) {
    this.running.delete(test.id);
    const ok = result.status === 'passed' || result.status === 'skipped';
    const final = ok || result.retry >= test.retries;
    if (final) {
      this.done++;
      if (ok) this.passed++;
      else this.failed++;
    }
    this.send();
  }

  async onEnd() {
    this.running.clear();
    this.send();
    await this.queue;
  }

  private send() {
    if (!this.enabled) return;
    const body = JSON.stringify({
      run_id: this.runId,
      total: this.total,
      done: this.done,
      passed: this.passed,
      failed: this.failed,
      current: [...this.running.values()],
    });
    this.queue = this.queue.then(async () => {
      try {
        await fetch(`${this.url}/api/progress`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-progress-token': this.token! },
          body,
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        /* progress is best-effort */
      }
    });
  }

  printsToStdio() {
    return false;
  }
}
