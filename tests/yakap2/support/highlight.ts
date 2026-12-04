import { test, type Locator, type Page, type TestInfo } from '@playwright/test';

/**
 * How long (ms) each highlight stays on screen.
 * On by default locally, off on CI; override with HIGHLIGHT_MS (0 disables).
 * Failed assertions are always marked (and the mark is kept) so the failure
 * screenshot shows which element the check was about.
 */
const HIGHLIGHT_MS = Number(process.env.HIGHLIGHT_MS ?? (process.env.CI ? 0 : 600));

/**
 * Which passed assertions get a screenshot attached to the report:
 *   "final" (default) - only the last assertion of each test (see attachFinalAssertion)
 *   "all"             - every assertion
 *   "none"            - no assertion screenshots (failure screenshots still come from the config)
 */
const SCREENSHOT_ASSERTIONS = process.env.SCREENSHOT_ASSERTIONS || 'final';

const lastAssertion = new WeakMap<TestInfo, { label: string; shot: Buffer }>();

const COLORS = {
  action: '37, 99, 235', // blue   - element about to be clicked / filled / selected
  pass: '22, 163, 74', //   green  - assertion passed on this element
  fail: '225, 29, 72', //   red    - assertion failed on this element
} as const;

type Kind = keyof typeof COLORS;

/**
 * Draws a box (and optional caption) over the element. An overlay is used
 * rather than an outline on the element because many fields sit in containers
 * that clip outlines. For select2-wrapped <select>s the visible widget is boxed.
 */
async function drawBox(locator: Locator, kind: Kind, label?: string, persist = false) {
  await locator.evaluate(
    (el, { rgb, kind, label, ms, persist }) => {
      const target = (el.tagName === 'SELECT' && el.parentElement?.querySelector('.select2-container')) || el;
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = target.getBoundingClientRect();

      const box = document.createElement('div');
      box.dataset.pwHighlight = kind;
      Object.assign(box.style, {
        position: 'fixed',
        left: `${r.left - 4}px`,
        top: `${r.top - 4}px`,
        width: `${r.width + 8}px`,
        height: `${r.height + 8}px`,
        border: `3px solid rgb(${rgb})`,
        borderRadius: '6px',
        background: `rgba(${rgb}, 0.12)`,
        boxShadow: `0 0 0 4px rgba(${rgb}, 0.25)`,
        pointerEvents: 'none',
        zIndex: '2147483647',
        boxSizing: 'border-box',
      });

      if (label) {
        const tag = document.createElement('div');
        tag.textContent = label;
        Object.assign(tag.style, {
          position: 'absolute',
          left: '-3px',
          // Caption above the box, or below it when there's no room at the top of the viewport.
          ...(r.top < 28 ? { top: '100%', marginTop: '4px' } : { bottom: '100%', marginBottom: '4px' }),
          padding: '2px 6px',
          borderRadius: '4px',
          background: `rgb(${rgb})`,
          color: '#fff',
          font: '600 11px/1.4 system-ui, sans-serif',
          whiteSpace: 'nowrap',
        });
        box.appendChild(tag);
      }

      document.body.appendChild(box);
      if (!persist) setTimeout(() => box.remove(), ms);
    },
    { rgb: COLORS[kind], kind, label, ms: HIGHLIGHT_MS, persist },
  );
}

export async function highlight(locator: Locator) {
  if (!HIGHLIGHT_MS) return;
  await drawBox(locator, 'action');
  await locator.page().waitForTimeout(HIGHLIGHT_MS);
}

/**
 * Runs an assertion about `locator` as a named report step and marks the
 * element: green with "✓ label" when it passes, red with "✗ label" when it fails.
 *
 *   await verify(admission.saveButton, 'Save is enabled', (l) => expect(l).toBeEnabled());
 */
export async function verify(locator: Locator, label: string, assertion: (l: Locator) => Promise<unknown>) {
  await test.step(`Verify: ${label}`, async () => {
    try {
      await assertion(locator);
    } catch (error) {
      // Mark the element if it exists at all, then surface the original failure.
      if ((await locator.count().catch(() => 0)) > 0) {
        await drawBox(locator.first(), 'fail', `✗ ${label}`, true).catch(() => {});
      }
      throw error;
    }
    const capture = SCREENSHOT_ASSERTIONS === 'all' || SCREENSHOT_ASSERTIONS === 'final';
    if (!HIGHLIGHT_MS && !capture) return;

    // Keep the green box up until the screenshot is taken, then show it for HIGHLIGHT_MS.
    const page = locator.page();
    await drawBox(locator, 'pass', `✓ ${label}`, true);
    if (capture) {
      const shot = await page.screenshot();
      if (SCREENSHOT_ASSERTIONS === 'all') {
        await test.info().attach(`assertion: ${label}`, { body: shot, contentType: 'image/png' });
      }
      lastAssertion.set(test.info(), { label, shot });
    }
    if (HIGHLIGHT_MS) await page.waitForTimeout(HIGHLIGHT_MS);
    await page.evaluate(() => document.querySelectorAll('[data-pw-highlight="pass"]').forEach((el) => el.remove()));
  }, { box: true });
}

/**
 * Call from afterEach: attaches the screenshot of the test's last passed
 * assertion (with its green box) as "final assertion: <label>". Failed tests
 * already get the config's failure screenshot, which shows the red box.
 */
export async function attachFinalAssertion(testInfo: TestInfo) {
  const last = lastAssertion.get(testInfo);
  if (!last || testInfo.status !== testInfo.expectedStatus || SCREENSHOT_ASSERTIONS !== 'final') return;
  await testInfo.attach(`final assertion: ${last.label}`, { body: last.shot, contentType: 'image/png' });
}

/**
 * Attaches a screenshot of the page as evidence for one line of the test
 * sheet's "Expected" column, named "expected: <label>". Unlike the assertion
 * screenshots it is always taken, also on headless runs.
 */
export async function captureExpected(page: Page, label: string) {
  await test.info().attach(`expected: ${label}`, { body: await page.screenshot(), contentType: 'image/png' });
}

export async function click(locator: Locator) {
  await highlight(locator);
  await locator.click();
}

export async function fill(locator: Locator, value: string) {
  await highlight(locator);
  await locator.fill(value);
}

export async function selectByLabel(locator: Locator, label: string) {
  await highlight(locator);
  await locator.selectOption({ label });
}

export async function press(locator: Locator, key: string) {
  await highlight(locator);
  await locator.press(key);
}
