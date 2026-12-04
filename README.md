# Playwright Test Automation

Automated browser tests that **anyone can run from the GitHub website**. No installs, no coding.

---

## ▶ How to run the tests (for non-technical users)

1. Open this repository on GitHub.
2. Click the **Actions** tab at the top.
3. On the left, click **▶ Run Automated Tests**.
4. On the right, click the grey **Run workflow** button.
5. Pick your options (or leave the defaults):
   - **Which tests to run?** `smoke` = quick check (~1 min), `regression` = full check, `all` = everything
   - **Which browser?** `chromium` (Chrome) is fine for most cases
   - **Website address**: leave empty
6. Click the green **Run workflow** button.
7. Wait until the run shows a ✅ (passed) or ❌ (failed). Refresh the page if needed.

### Seeing the results
- Click the run. The **summary** at the top shows how many tests passed and failed.
- **Report website**: click the link under **Publish report** (shown when running on `main`).
- **Or download it**: scroll to **Artifacts**, download **test-report**, unzip, open `index.html`.
  Failed tests include a screenshot, video and step-by-step trace.

> Tests also run automatically every weekday morning and whenever code is changed.

---

## For engineers

### One-time repo setup
1. **Settings → Pages → Source:** choose **GitHub Actions** (gives the report a clickable link).
2. *(Optional)* **Settings → Secrets and variables → Actions**
   - Secrets: `APP_USERNAME`, `APP_PASSWORD`
   - Variables: `BASE_URL` (default site under test)
3. *(Optional)* Add your boss as a collaborator with **Write** role (needed to click *Run workflow*).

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
```

### Adding a test
Create `tests/specs/<feature>.spec.ts`, import `test`/`expect` from `../fixtures`, and put `@smoke` and/or `@regression` in the title so it appears in the dropdown suites. Test data uses `sdetPrefix()` → `SDET-DDMMYY-hhmmss`.
