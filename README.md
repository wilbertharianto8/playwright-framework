# Playwright Test Automation

Automated browser tests that **anyone can run from the GitHub website**. No installs, no coding.

---

## ▶ How to run the tests (no GitHub account needed)

1. Open the **test runner page** link the QA team gave you (bookmark it, it works on a phone too).
2. The first time, type the **passcode** and press **Continue**. It is remembered on that device.
3. All tests run in Chrome every time, so there is nothing to choose.
4. Press **▶ Run tests**.
5. While the tests run, the page shows a spinning icon, a timer (minutes:seconds), how many test cases have finished (for example **3 of 5**, with passed and failed counts) and which test case is running now. The Run button is locked until the run ends.
   - Need to cancel? Press **⏹ Force stop** and confirm. The run stops within a few seconds.
6. When it says **✅ Finished**, **❌ Finished** or **⏹ Stopped**, press **📊 Open latest test report** to see the results for every test. Failed tests include a screenshot, a video and a step-by-step replay.

> Tests also run automatically every weekday morning and whenever code is changed.

---

## For engineers

### One-time setup (about 15 minutes, free Cloudflare account)

How it fits together: the boss opens the **runner page** (a Cloudflare Worker), which starts the GitHub Actions workflow using a token only the Worker knows. The workflow publishes the HTML report to **Cloudflare Pages**, which is where the "latest report" link points.

1. **Cloudflare report site.** In Cloudflare, create an API token with **Account → Cloudflare Pages → Edit**. Add these as GitHub repo secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The first run creates the `pw-test-report` Pages project (override it with the repo variable `CF_PAGES_PROJECT`). The report URL is `https://pw-test-report.pages.dev`.
2. **GitHub token for the runner page.** GitHub → Settings → Developer settings → *Fine-grained tokens*. Limit it to **this repo only**, with permission **Actions: Read and write**.
3. **Deploy the runner page:**
   ```bash
   cd runner-page
   # edit wrangler.toml: GH_OWNER, REPORT_URL
   npx wrangler login
   npx wrangler secret put GH_TOKEN       # paste the token from step 2
   npx wrangler secret put RUN_PASSCODE   # choose a passcode for your boss
   npx wrangler deploy                    # prints https://test-runner.<you>.workers.dev
   ```
4. Send your boss the workers.dev link and the passcode.
5. *(Optional)* Repo secrets `APP_USERNAME` / `APP_PASSWORD` and repo variable `BASE_URL` for the app under test.
6. *(Recommended)* Anyone with the report URL can open it. To lock it down, put both URLs behind **Cloudflare Zero Trust → Access** with an email one-time-PIN rule (free for up to 50 users). Your boss then signs in with their email, and still needs no GitHub account.

Live progress: the reporter `tests/progress-reporter.ts` posts progress to the page's `/api/progress` during CI runs. It needs the repo variable `PROGRESS_URL` (the runner page URL) and the secret `PROGRESS_TOKEN`, which must match the Worker secret `PROGRESS_TOKEN`. Progress is stored in the D1 database `test-runner-progress` (create the table from `runner-page/migrations/0001_progress.sql`). Rows older than 7 days are deleted automatically.

Local preview of the runner page: put `GH_TOKEN=...` and `RUN_PASSCODE=...` in `runner-page/.dev.vars` (git-ignored), then run `npx wrangler dev`.

### Local run
```bash
npm ci
npx playwright install chromium
npm run test:smoke        # or: npm test, npm run test:regression, npm run report
```
Copy `.env.example` values into your shell to override the site or credentials.

### Structure
```
.github/workflows/run-tests.yml   # the "Run workflow" button + schedule + CI
playwright.config.ts              # browsers, reporters, base URL
tests/pages/                      # Page Objects
tests/fixtures.ts                 # shared fixtures, creds, SDET test-data prefix
tests/specs/                      # test files (tag with @smoke / @regression)
runner-page/                      # no-login "Run tests" page (Cloudflare Worker)
```

### Adding a test
Create `tests/specs/<feature>.spec.ts`, import `test`/`expect` from `../fixtures`, and put `@smoke` and/or `@regression` in the title so it appears in the dropdown suites. Test data uses `sdetPrefix()` → `SDET-DDMMYY-hhmmss`.

## Speed: sign-in and page reuse (YAKAP 2.0 UI tests)

- The signed-in session is saved to `.auth/yakap2-<worker>.json` (git-ignored) and reused across runs. A real login only happens when it is older than `YAKAP2_AUTH_MAX_AGE_H` hours (default 8) or no longer signed in. Delete `.auth/` to force a fresh login.
- Each worker keeps one browser page for all its tests, so the app is not rebuilt for every test. Routes are cleared after each test, and a screenshot is attached when a test fails.
- The FPE form URL is remembered after the first search, so later tests open the form directly.
- `YAKAP2_FRESH_PAGE=true` brings back a new page per test, with per-test trace and video, for debugging.
