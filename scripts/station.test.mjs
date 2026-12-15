import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';

test('station accepts interactions before artwork loads and counts each meal once', async () => {
	const browser = await chromium.launch({ channel: 'chrome' });
	const page = await browser.newPage({ reducedMotion: 'reduce' });
	const artwork = Promise.withResolvers();
	try {
		// Keep window.load pending without tying the test to network speed.
		await page.route(/travellers.*\.webp/, async (route) => {
			await artwork.promise;
			await route.continue();
		});
		await page.goto(process.env.STATION_URL || 'http://localhost:4321/', { waitUntil: 'domcontentloaded' });
		const feed = page.locator('.treat');
		await feed.click({ timeout: 5000 });
		assert.equal(await page.evaluate(() => document.readyState), 'interactive');
		assert.match(await feed.innerText(), /1$/);
		await page.locator('[data-easter-egg-trigger]').click({ clickCount: 5 });
		assert.ok(await page.locator('[data-easter-egg-overlay]').isVisible());
		await page.keyboard.press('Escape');

		artwork.resolve();
		await page.waitForLoadState('load');
		await feed.click();
		assert.match(await feed.innerText(), /2$/);
		await page.locator('[aria-controls="station-menu"]').click();
		await page.locator('[href$="#pidan"]').click();
		await page.locator('[data-pidan-root][data-mode="real"]').waitFor({ state: 'attached' });
		assert.equal(await page.locator('[data-pidan-fish-count]').textContent(), '2');
	} finally {
		artwork.resolve();
		await browser.close();
	}
});
