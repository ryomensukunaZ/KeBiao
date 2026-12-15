'use strict';

// Build KeBiao.html first. Only this optional test needs Playwright.
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const app = pathToFileURL(resolve(__dirname, '..', 'KeBiao.html')).href;

async function exercise(browser, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, offline: true });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const modal = page.locator('#modal');
    const submit = () => modal.locator('button[type=submit]').click();
    const rows = page.locator('#list .row');
    const conflicts = () => page.locator('#status.alert').count();
    const action = name => page.locator('[data-action="' + name + '"]').first().click();
    async function downloadBuffer(trigger) {
      const [download] = await Promise.all([page.waitForEvent('download'), trigger()]);
      const chunks = [];
      for await (const chunk of await download.createReadStream()) chunks.push(chunk);
      return { filename: download.suggestedFilename(), buffer: Buffer.concat(chunks) };
    }
    async function checkWidth() {
      // Scrolling inside the timetable is expected on narrow screens.
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(extra <= 1, `Page overflows by ${extra}px at ${viewport.width}px`);
    }
    async function addCourse(name, frequency, start) {
      await page.locator('.side-heading [data-action=add]').click();
      await modal.locator('[name=name]').fill(name);
      await modal.locator('[name=room]').fill('A101');
      await modal.locator('[name=day]').selectOption('1');
      await modal.locator('[name=frequency]').selectOption(frequency);
      await modal.locator('[name=start]').fill(start);
      await modal.locator('[name=end]').fill('10:00');
      await submit();
      await rows.filter({ hasText: name }).waitFor();
    }

    await page.goto(app);
    await rows.first().waitFor();
    await checkWidth();
    assert.ok(await page.locator('.scroller').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    // An edited example becomes a real course.
    await rows.first().click();
    await modal.locator('[name=name]').fill('保留的課');
    await submit();
    await page.locator('[data-action=clearDemo]').click();
    await submit();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.innerText(), /保留的課/);
    await action('more');
    await action('reset');
    await submit();
    assert.equal(await rows.count(), 0);
    await action('settings');
    await modal.locator('[name=start]').fill('2026-12-21');
    await modal.locator('[name=end]').fill('2027-02-01');
    await submit();

    await addCourse('單週實習', 'odd', '09:00');
    await addCourse('雙週實習', 'even', '09:00');
    assert.equal(await conflicts(), 0, 'Alternating weeks should not conflict');
    await addCourse('重疊課程', 'all', '09:30');
    assert.equal(await conflicts(), 1, 'Weekly overlap should be flagged');
    await rows.filter({ hasText: '重疊課程' }).click();
    await modal.locator('[data-action=delete]').click();
    await submit();
    assert.equal(await conflicts(), 0);

    await page.reload();
    assert.equal(await rows.count(), 2, 'Edited timetable should survive reload');
    await checkWidth();
    await action('holidays');
    await modal.locator('[type=date]').fill('2027-01-04');
    await submit();
    await rows.filter({hasText:'雙週實習'}).click();
    await modal.locator('summary').click();
    await modal.locator('[type=date]').fill('2027-01-11');
    await modal.locator('.dates .inline button').click();
    await submit();
    for (const [week, name] of [[1,'單週實習'],[2,'雙週實習'],[3,''],[4,''],[5,'單週實習']]) {
      await page.locator('#week').selectOption(String(week));
      const blocks = page.locator('.block');
      assert.equal(await blocks.count(), name ? 1 : 0);
      if (name) assert.ok((await blocks.innerText()).includes(name));
    }
    await action('more');
    const backup = await downloadBuffer(() => action('backup'));
    await action('more');
    await action('reset');
    await submit();
    assert.equal(await rows.count(), 0);
    await action('more');
    await page.locator('#file').setInputFiles({
      name:'invalid.json', mimeType:'application/json', buffer:Buffer.from('{}')
    });
    await modal.locator('#error').waitFor({state:'visible'});
    assert.equal(await rows.count(), 0);
    await page.locator('#file').setInputFiles({
      name:backup.filename, mimeType:'application/json', buffer:backup.buffer
    });
    await submit();
    assert.equal(await rows.count(), 2);
    await page.locator('#export').click();
    const download = await downloadBuffer(submit);
    assert.match(download.filename, /\.ics$/i);
    const ics = download.buffer.toString('utf8').replace(/\r\n /g, '');
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.equal(ics.match(/^BEGIN:VEVENT$/gm)?.length, 2);
    assert.equal(ics.match(/^RRULE:FREQ=WEEKLY;INTERVAL=2;/gm)?.length, 2);
    assert.match(ics, /^SUMMARY:單週實習$/m);
    assert.match(ics, /^SUMMARY:雙週實習$/m);
    assert.match(ics, /^EXDATE:20270104T010000Z$/m);
    assert.match(ics, /^EXDATE:20270111T010000Z$/m);
    assert.doesNotMatch(ics, /重疊課程/);
    assert.deepEqual(errors, []);
    console.log(`Passed offline UI smoke test at ${viewport.width}×${viewport.height}`);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined
  });
  try {
    await exercise(browser, { width: 1440, height: 900 });
    await exercise(browser, { width: 390, height: 844 });
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
