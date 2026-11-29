import assert from 'node:assert/strict';

export async function verifySearchBrowser(origin, cookie, story) {
  const { chromium } = await import(process.env.TOEIC_BROWSER_MODULE);
  const browser = await chromium.launch({
    executablePath: process.env.TOEIC_CHROMIUM ?? '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    const login = await browser.newPage({
      viewport: { width: 1280, height: 850 },
    });
    await login.goto(origin + '/login');
    await login.getByLabel('Email').fill('learner@example.test');
    await login.getByLabel('Mật khẩu').fill('incorrect fixture');
    await login.getByRole('button', { name: 'Đăng nhập' }).click();
    await login
      .getByRole('status')
      .filter({ hasText: 'Đăng nhập chưa thành công' })
      .waitFor();
    await login.getByLabel('Email').fill('learner@example.test');
    await login.getByLabel('Mật khẩu').fill('Fixture password');
    await login.getByRole('button', { name: 'Đăng nhập' }).click();
    await login.waitForURL(origin + '/dashboard');
    await login.getByRole('heading', { name: /Chào/ }).waitFor();
    await login.close();
    const context = await browser.newContext({
      viewport: { width: 320, height: 720 },
    });
    const [name, ...parts] = cookie.split('=');
    await context.addCookies([{ name, value: parts.join('='), url: origin }]);
    const page = await context.newPage();
    await page.goto(origin + '/search');
    await page.getByRole('heading', { name: 'Tìm kiếm nội dung' }).waitFor();
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'Đến nội dung chính',
    );
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main');
    await page.getByText('Menu học tập', { exact: true }).focus();
    await page.keyboard.press('Enter');
    await page
      .getByRole('navigation', { name: 'Điều hướng di động' })
      .waitFor();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    assert.equal(
      await page.evaluate(() => document.activeElement?.textContent?.trim()),
      'Menu học tập',
    );
    await page
      .getByRole('navigation', { name: 'Điều hướng di động' })
      .waitFor({ state: 'hidden' });
    const field = page.getByRole('searchbox', { name: 'Từ khóa' });
    let requests = 0;
    page.on('request', (request) => {
      if (request.url().includes('/api/search?')) requests += 1;
    });
    await field.focus();
    await page.keyboard.type('office', { delay: 30 });
    await page
      .getByRole('link', { name: 'Kết quả story 1', exact: true })
      .waitFor();
    assert.equal(requests, 1);
    assert.equal(
      await field.evaluate((el) => el === document.activeElement),
      true,
    );
    const filter = page.getByLabel('Loại nội dung');
    await filter.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page
      .getByRole('link', { name: 'Kết quả word 1', exact: true })
      .waitFor();
    const next = page.getByRole('link', { name: 'Trang tiếp' });
    await next.focus();
    await page.keyboard.press('Enter');
    await page
      .getByRole('link', { name: 'Kết quả word 13', exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() => document.activeElement?.id),
      'search-results',
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      320,
    );
    await field.fill('error');
    await field.press('Enter');
    await page
      .getByRole('alert')
      .filter({ hasText: 'Không thể tải kết quả.' })
      .waitFor();
    await page.getByRole('button', { name: 'Thử lại' }).press('Enter');
    await page
      .getByRole('alert')
      .filter({ hasText: 'Không thể tải kết quả.' })
      .waitFor();
    await field.fill('absent');
    await field.press('Enter');
    await page
      .getByRole('status')
      .filter({ hasText: 'Không tìm thấy kết quả' })
      .waitFor();

    await page.goto(origin + '/reading/' + story);
    const paragraph = page
      .getByRole('article')
      .locator('p.lesson-body')
      .first();
    await paragraph.waitFor();
    assert.equal(
      await paragraph.evaluate((el) => getComputedStyle(el).fontSize),
      '18px',
    );
    const regular = page.getByRole('radio', { name: 'Chuẩn' });
    await regular.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(
      await paragraph.evaluate((el) => getComputedStyle(el).fontSize),
      '26px',
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      320,
    );
    await page.setViewportSize({ width: 768, height: 850 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      768,
    );
    await page.setViewportSize({ width: 1280, height: 850 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      1280,
    );
  } finally {
    await browser.close();
  }
}
