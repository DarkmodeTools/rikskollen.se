import { test, expect } from './fixtures';
test('session selection survives SSR, pagination, detail and historical navigation', async ({
  page,
  app,
  request,
}) => {
  const html = await (
    await request.get(app.url + '/voteringar?session=2026%2F27')
  ).text();
  expect(html).toContain('Huvudvoteringar · 2026/27');
  await page.goto('/voteringar?session=2026%2F27');
  await expect(
    page
      .getByRole('navigation', { name: 'Välj riksmöte' })
      .getByRole('link', { name: '2026/27 · aktuellt' }),
  ).toHaveAttribute('aria-current', 'true');
  await expect(
    page.getByText('Huvudvoteringar · 2026/27', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Nästa →', exact: true }).click();
  await expect(page).toHaveURL(
    /session=2026%2F27.*page=2|page=2.*session=2026%2F27/,
  );
  await page
    .getByRole('navigation', { name: 'Välj riksmöte' })
    .getByRole('link', { name: '2025/26', exact: true })
    .click();
  await expect(
    page.getByText('Huvudvoteringar · 2025/26', { exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.has('page')).toBe(false);
  await page.goto('/?session=2026%2F27');
  await expect(
    page.getByText(/Underlaget gäller riksmötet 2026\/27/),
  ).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://rikskollen.se/?session=2026%2F27',
  );
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Ledamöter', exact: true })
    .click();
  await expect(page).toHaveURL(/session=2026%2F27/);
  await page
    .getByRole('link', { name: /Test Ledamot/ })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'Registrerade röster · 2026/27' }),
  ).toBeVisible();
  expect(
    app.requests.some(
      (url) =>
        new URL(url, 'http://fixture').pathname.endsWith('/votes') &&
        new URL(url, 'http://fixture').searchParams.get('session') ===
          '2026/27',
    ),
  ).toBe(true);
  await page.screenshot({
    path: `../../outputs/session-202627-${test.info().project.name}.png`,
    fullPage: true,
  });
});
test('new session without imported data stays explicitly unavailable', async ({
  page,
  app,
}) => {
  app.scenario = 'empty';
  await page.goto('/voteringar?session=2026%2F27');
  await expect(
    page.getByText('Ingen slutförd voteringsimport ännu.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Huvudvoteringar · 2026/27', { exact: true }),
  ).toBeVisible();
  await page.goto('/datastatus?session=2026%2F27');
  await expect(
    page
      .getByRole('navigation', { name: 'Välj riksmöte' })
      .getByRole('link', { name: '2026/27 · aktuellt' }),
  ).toHaveAttribute('aria-current', 'true');
});
