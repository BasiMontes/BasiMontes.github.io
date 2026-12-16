import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const data = JSON.parse(readFileSync(path.join(process.cwd(), 'site', 'resultados', 'data.json'), 'utf8'));
const evaluation = data.project_c.evaluations[0];
const failedCase = evaluation.cases.find((item: { passed: boolean }) => !item.passed);
const failing = evaluation.cases.filter((item: { passed: boolean }) => !item.passed);
const sourceUrls = new Set([
  ...data.project_b.runs.map((run: { source: { url: string } }) => run.source.url),
  ...data.project_c.evaluations.map((item: { source: { url: string } }) => item.source.url),
  data.project_c.gate.source.url,
  data.project_c.bridge.source.url,
]);

test.beforeEach(async ({ page }) => {
  await page.goto('/resultados.html');
  await expect(page.locator('#b-runs .run-card')).toHaveCount(data.project_b.runs.length);
});

test('presenta la tesis y las dos ejecuciones de B', async ({ page }) => {
  await expect(page).toHaveTitle(/Resultados/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Resultados con procedencia');
  await expect(page.locator('#b-runs .run-card')).toHaveCount(2);
  await expect(page.locator('#b-runs .run-card[data-status="failed"]')).toHaveCount(1);
  await expect(page.locator('#b-case .finding')).toContainText('test_defect');
});

test('la tabla y las tarjetas coinciden con data.json', async ({ page }) => {
  await expect(page.locator('#c-cases-body tr[data-case]')).toHaveCount(evaluation.total_cases);
  await expect(page.locator('#c-dimensions .dimension')).toHaveCount(evaluation.dimensions.length);
  await expect(page.locator('#sources-body tr')).toHaveCount(sourceUrls.size);
  await expect(page.locator('#c-count')).toContainText(`${evaluation.total_cases} de ${evaluation.total_cases}`);
});

test('cada bloque muestra su procedencia', async ({ page }) => {
  for (const run of data.project_b.runs) {
    await expect(page.locator('#sources-body')).toContainText(run.source.path);
  }
  await expect(page.locator('#sources-body')).toContainText(evaluation.source.path);
  await expect(page.locator('#sources-body')).toContainText(data.project_c.gate.source.path);
});

test('filtra por dimensión y por estado', async ({ page }) => {
  const dimension = evaluation.dimensions.find((item: { name: string }) => item.name === 'safety') ?? evaluation.dimensions[0];

  await page.getByRole('button', { name: dimension.name, exact: true }).click();
  await expect(page.locator('#c-cases-body tr[data-case]:visible')).toHaveCount(dimension.cases);
  await expect(page.locator('#c-count')).toContainText(`${dimension.cases} de ${evaluation.total_cases}`);

  await page.getByRole('button', { name: 'Todas', exact: true }).click();
  await page.getByRole('button', { name: 'Solo fallos', exact: true }).click();
  await expect(page.locator('#c-cases-body tr[data-case]:visible')).toHaveCount(failing.length);
  await expect(page.locator('#c-count')).toContainText(`${failing.length} de ${evaluation.total_cases}`);
  await expect(page.getByRole('button', { name: 'Solo fallos' })).toHaveAttribute('aria-pressed', 'true');
});

test('el detalle de un fallo se abre con teclado', async ({ page }) => {
  const summary = page.locator(`#c-cases-body tr[data-detail="${failedCase.case_id}"] summary`);
  await summary.focus();
  await page.keyboard.press('Enter');

  const details = page.locator(`#c-cases-body tr[data-detail="${failedCase.case_id}"] details`);
  await expect(details).toHaveAttribute('open', '');
  await expect(details).toContainText(failedCase.failed_checks[0].name);
});

test('no hay desbordamiento horizontal a 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('muestra un aviso si no puede cargar el JSON', async ({ page }) => {
  await page.route('**/resultados/data.json', (route) => route.abort());
  await page.goto('/resultados.html');

  const alert = page.locator('#data-error');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('No se pudo cargar la evidencia');
  await expect(alert.getByRole('link', { name: 'Agentic QA System' })).toHaveAttribute('href', 'https://github.com/BasiMontes/Agentic-QA-System');
  await expect(page.locator('#b-runs')).toBeHidden();
});

// La portada elige el idioma según el navegador: se fija el español para buscar el enlace por su texto.
test.describe('desde el portfolio', () => {
  test.use({ locale: 'es-ES' });

  test('el menú enlaza a la página de resultados', async ({ page, isMobile }) => {
    await page.goto('/');
    if (isMobile) await page.locator('#menu').click();
    await page.locator('#nav').getByRole('link', { name: 'Resultados', exact: true }).click();
    await expect(page).toHaveURL(/\/resultados\.html$/);
  });
});

test('sin violaciones de accesibilidad detectables por axe', async ({ page }) => {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
