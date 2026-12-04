import fs from 'node:fs';
import path from 'node:path';
import { test as base, type Page } from '@playwright/test';

export interface WorkerLoginOptions {
  /** Short app name, used in the saved-session file name. */
  app: string;
  baseURL: string;
  /** Logs in on a fresh page. parallelIndex lets each worker pick its own account. */
  login: (page: Page, parallelIndex: number) => Promise<void>;
}

/**
 * A `test` that logs in once per worker and starts every test already signed in.
 *
 * The first test in each worker performs the real login and saves the session
 * (cookies + localStorage) to test-results/.auth/<app>-<n>.json; later tests in
 * that worker load the saved session instead of logging in again. test-results
 * is wiped at the start of every run, so each run still logs in fresh.
 */
export function testWithWorkerLogin({ app, baseURL, login }: WorkerLoginOptions) {
  return base.extend<object, { workerStorageState: string }>({
    storageState: ({ workerStorageState }, use) => use(workerStorageState),

    workerStorageState: [
      async ({ browser }, use, workerInfo) => {
        const file = path.join(workerInfo.project.outputDir, '.auth', `${app}-${workerInfo.parallelIndex}.json`);
        if (!fs.existsSync(file)) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          const context = await browser.newContext({ storageState: undefined, baseURL });
          const page = await context.newPage();
          await login(page, workerInfo.parallelIndex);
          await context.storageState({ path: file });
          await context.close();
        }
        await use(file);
      },
      // A normal login should finish well within 60 s; fail fast if the page doesn't load.
      { scope: 'worker', timeout: 120_000 },
    ],
  });
}
