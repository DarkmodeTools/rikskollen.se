import { test, expect } from './fixtures';
test('latest session is first and preselected at root, with session routes through navigation', async ({
  page,
  app,
  request,
}) => {
  const response = await request.get(app.url + '/', { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers()['location']).toBe('/2026-27');
  const html = await (await request.get(app.url + '/')).text();
  expect(html).toContain('Underlaget gäller riksmötet 2026/27');
  await page.goto('/');
  await expect(page).toHaveURL('/2026-27');
  const picker = page.getByRole('navigation', { name: 'Välj riksmöte' });
  await expect(picker.getByRole('link').first()).toHaveText(
    '2026/27 · aktuellt',
  );
  await expect(picker.getByRole('link').first()).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://rikskollen.se/2026-27',
  );
  await expect(page.getByRole('heading',{name:'Vad finns i underlaget?'})).toBeVisible();
  await page.screenshot({path:`../../outputs/session-path-current-${test.info().project.name}.png`,fullPage:true});
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Voteringar', exact: true })
    .click();
  await expect(page).toHaveURL('/2026-27/voteringar');
  await expect(
    page.getByText('Huvudvoteringar · 2026/27', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('31 voteringar', { exact: true })).toBeVisible();
  await picker.getByRole('link', { name: '2025/26', exact: true }).click();
  await expect(page.getByText('25 voteringar', { exact: true })).toBeVisible();
  await picker.getByRole('link', { name: '2026/27 · aktuellt' }).click();
  await expect(page.getByText('31 voteringar', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Nästa →', exact: true }).click();
  await expect(page).toHaveURL('/2026-27/voteringar?page=2');
  await picker.getByRole('link', { name: '2025/26', exact: true }).click();
  await expect(page).toHaveURL('/2025-26/voteringar');
  await expect(
    page.getByText('Huvudvoteringar · 2025/26', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Ledamöter', exact: true })
    .click();
  await expect(page).toHaveURL('/2025-26/ledamoter');
  await page
    .getByRole('link', { name: /Test Ledamot/ })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'Registrerade röster · 2025/26' }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Välj riksmöte' })
    .getByRole('link', { name: '2026/27 · aktuellt' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Registrerade röster · 2026/27' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/2026-27\/ledamot\//);
  expect(
    app.requests.some(
      (value) =>
        new URL(value, 'http://fixture').searchParams.get('session') ===
        '2026/27',
    ),
  ).toBe(true);
  expect(new URL(page.url()).searchParams.has('session')).toBe(false);
});
test('legacy session queries, historic IDs and filters redirect to named routes', async ({
  page,
  app,
  request,
}) => {
  for (const [old, target] of [
    ['/voteringar?session=2025%2F26&page=2', '/2025-26/voteringar?page=2'],
    ['/?q=Test&page=2', '/2026-27/ledamoter?q=Test&page=2'],
    ['/arende/HD01TU8', '/2025-26/arende/HD01TU8'],
    ['/arende/HE01NU8', '/2026-27/arende/HE01NU8'],
    ['/votering/old-vote-id', '/2025-26/votering/old-vote-id'],
  ]) {
    const response = await request.get(app.url + old, { maxRedirects: 0 });
    expect(response.status()).toBe(302);
    expect(response.headers()['location']).toBe(target);
  }
  expect((await request.get(app.url + '/2024-25/voteringar')).status()).toBe(
    404,
  );
  expect(
    (await request.get(app.url + '/voteringar?session=2024%2F25')).status(),
  ).toBe(400);
  await page.goto('/?session=2025%2F26');
  await expect(page).toHaveURL('/2025-26');
  await expect(
    page.getByText(/Underlaget gäller riksmötet 2025\/26/),
  ).toBeVisible();
  await page.goto('/2026-27/om#integritet');
  await expect(page.locator('#privacy-title')).toBeInViewport();
  await page.reload();
  await expect(page.locator('#privacy-title')).toBeInViewport();
});
test('current session with no imported data stays unavailable', async ({
  page,
  app,
}) => {
  app.scenario = 'empty';
  await page.goto('/');
  await expect(page).toHaveURL('/2026-27');
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Voteringar', exact: true })
    .click();
  await expect(
    page.getByText('Ingen slutförd voteringsimport ännu.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Huvudvoteringar · 2026/27', { exact: true }),
  ).toBeVisible();
});

test('path-only session changes refetch overview and coverage without pagination changes', async ({
  page,
  app,
}) => {
  await page.goto('/2026-27');
  await expect(
    page.getByRole('heading', { name: 'Vad finns i underlaget?' }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Välj riksmöte' })
    .getByRole('link', { name: '2025/26', exact: true })
    .click();
  await expect
    .poll(() =>
      app.requests
        .filter((value) => value.startsWith('/api/overview'))
        .map((value) =>
          new URL(value, 'http://fixture').searchParams.get('session'),
        )
        .at(-1),
    )
    .toBe('2025/26');
  await page.goto('/2026-27/datastatus');
  await expect(
    page.getByRole('article', { name: 'Registrerade voteringar', exact: true }),
  ).toContainText('2026/27');
  await page
    .getByRole('navigation', { name: 'Välj riksmöte' })
    .getByRole('link', { name: '2025/26', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Registrerade voteringar', exact: true }),
  ).toContainText('2025/26');
});
