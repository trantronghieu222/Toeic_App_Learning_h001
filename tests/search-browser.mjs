import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

export async function verifySearchBrowser(origin, cookie, story, adminCookie) {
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
    await login.getByRole('heading', { name: 'Học từ vựng TOEIC' }).waitFor();
    await login.close();
    const context = await browser.newContext({
      viewport: { width: 320, height: 720 },
    });
    const [name, ...parts] = cookie.split('=');
    await context.addCookies([{ name, value: parts.join('='), url: origin }]);
    const page = await context.newPage();
    await page.goto(origin + '/search');
    await page.getByRole('heading', { name: 'Tìm từ vựng' }).waitFor();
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
      .getByRole('link', { name: 'Kết quả word 1', exact: true })
      .waitFor();
    assert.equal(requests, 1);
    assert.equal(
      await field.evaluate((el) => el === document.activeElement),
      true,
    );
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

    await page.goto(origin + '/vocabulary/study?mode=cards&topic=office');
    await page.getByRole('button', { name: 'Lật thẻ' }).press('Enter');
    await page.getByText('cuộc họp', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Lưu vào sổ từ' }).press('Enter');
    await page.getByText('Đã lưu vào sổ từ.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Xem kết quả nhóm' }).press('Enter');
    await page
      .getByRole('heading', { name: 'Đã hoàn thành nhóm từ' })
      .waitFor();

    await page.goto(origin + '/vocabulary/study?mode=sentences');
    await page.getByText('English fixture', { exact: true }).waitFor();
    await page
      .getByRole('button', { name: 'Xem nghĩa và bản dịch' })
      .press('Enter');
    await page.getByText('Bản dịch', { exact: true }).waitFor();

    await page.goto(origin + '/vocabulary/study?mode=choices');
    await page.getByRole('button', { name: /lịch trình/ }).press('Enter');
    await page.getByText('Chưa đúng. Đáp án là', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Thẻ tiếp theo' }).press('Enter');
    await page.getByRole('button', { name: /lịch trình/ }).press('Enter');
    await page.getByText('Chính xác!', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Xem kết quả nhóm' }).press('Enter');
    await page
      .getByText('Bạn trả lời đúng 1 / 2 câu.', { exact: true })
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
    const routes = [
      '/',
      '/login',
      '/register',
      '/dashboard',
      '/vocabulary',
      '/vocabulary/notebook',
      '/vocabulary/review',
      '/vocabulary/study?mode=cards',
      '/vocabulary/study?mode=sentences',
      '/vocabulary/study?mode=choices',
      '/study-plan',
      '/notifications',
      '/profile',
    ];
    const output = process.env.TOEIC_VISUAL_OUTPUT;
    if (output) await mkdir(output, { recursive: true });
    async function verifyLayout(route, width) {
      await page.goto(origin + route);
      await page.locator('main h1').first().waitFor();
      const metrics = await page.evaluate(async () => {
        await document.fonts.ready;
        return {
          font: getComputedStyle(document.body).fontFamily,
          fontLoaded: document.fonts.check(
            '400 14px "Be Vietnam Pro"',
            'Tiếng Việt',
          ),
          width: document.documentElement.scrollWidth,
        };
      });
      assert.match(metrics.font, /Be Vietnam Pro/, route);
      assert.equal(metrics.fontLoaded, true, route);
      assert.equal(metrics.width, width, `${route} at ${width}px`);
      if (
        output &&
        ['/', '/login', '/dashboard', '/courses', '/admin'].includes(route)
      ) {
        await page.screenshot({
          path: `${output}/${route.slice(1) || 'home'}-${width}.png`,
        });
      }
    }
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      for (const route of routes) await verifyLayout(route, width);
    }
    const [adminName, ...adminParts] = adminCookie.split('=');
    await context.addCookies([
      { name: adminName, value: adminParts.join('='), url: origin },
    ]);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      await verifyLayout('/admin', width);
    }
  } finally {
    await browser.close();
  }
}
