import { test, expect } from '@playwright/test';
test('cleans up resources and cancels the response stream in a browser', async ({ page }) => {
  await page.addInitScript(() => {
    window.cleanupCalls = { socket: 0, worker: 0 };
    const close = WebSocket.prototype.close;
    WebSocket.prototype.close = function(...args) { window.cleanupCalls.socket++; return close.apply(this, args); };
    const terminate = Worker.prototype.terminate;
    Worker.prototype.terminate = function(...args) { window.cleanupCalls.worker++; return terminate.apply(this, args); };
  });
  await page.goto('/');
  expect(await page.evaluate(() => window.mode)).toBe(process.env.BROWSER_PRODUCTION === '1' ? 'production' : 'development');
  await page.evaluate(() => window.mountApp());
  await expect.poll(() => page.evaluate(() => window.events.socket && window.events.worker > 0 && window.events.interval > 0 && window.events.fetchStarted)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect(await page.evaluate(() => window.events.resize)).toBe(1);
  await page.evaluate(() => window.unmountApp());
  await expect.poll(() => page.evaluate(() => window.events.fetchAborted)).toBe(true);
  const before = await page.evaluate(() => ({ ...window.events }));
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(1700);
  const after = await page.evaluate(() => ({ ...window.events }));
  expect(after.interval).toBe(before.interval); expect(after.resize).toBe(before.resize); expect(after.worker).toBe(before.worker);
  expect(after.timeout).toBe(0);
  expect(await page.evaluate(() => window.cleanupCalls)).toEqual({ socket: 1, worker: 1 });
});
