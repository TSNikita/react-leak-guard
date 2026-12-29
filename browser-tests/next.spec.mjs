import { test, expect } from '@playwright/test';
test('Next.js production renders on the server and hydrates the client hook', async ({ page, request }) => {
  test.skip(process.env.NEXT_CHECK !== '1', 'Next fixture runs in its own CI step');
  const response = await request.get('http://127.0.0.1:18767/');
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain('SSR guard check');
  await page.goto('http://127.0.0.1:18767/');
  await expect(page.getByText('Value: 1')).toBeVisible();
});
