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

// La página elige el idioma según el navegador; las pruebas de abajo comprueban el texto en español.
test.use({ locale: 'es-ES' });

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

for (const tema of ['light', 'dark']) {
  test(`sin violaciones de accesibilidad detectables por axe en tema ${tema}`, async ({ page }) => {
    // Sin transiciones: si no, axe mide el color a mitad del cambio de tema.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema);
    // Dos fotogramas: el cambio de color tiene que estar pintado antes de medirlo.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('la cabecera marca la página actual', async ({ page }) => {
  await expect(page.locator('#site-nav a[aria-current="page"]')).toHaveText('Resultados');
});

test('en móvil, el menú de la cabecera se abre y se cierra', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'el menú desplegable solo existe en móvil');
  const button = page.locator('#menu');
  await expect(page.locator('#site-nav')).toBeHidden();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#site-nav')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
});

test.describe('idioma', () => {
  test('el botón ES · EN traduce la página y repinta los datos', async ({ page, isMobile }) => {
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('#titulo')).toHaveText('Resultados con procedencia');
    await page.locator('#lang').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#titulo')).toHaveText('Results with provenance');
    await expect(page).toHaveTitle(/Results with provenance/);
    await expect(page.locator('#b-pipeline')).toContainText('Requirement');
    await expect(page.locator('#c-filters')).toContainText('Failures only');
    await expect(page.locator('#c-count')).toHaveText(new RegExp(`^${evaluation.cases.length} of ${evaluation.cases.length} cases$`));
    await expect(page.locator('#gate-panel')).toContainText('How the gate decides');
    await expect(page.locator('#site-nav a[aria-current="page"]')).toHaveText('Results');
    if (isMobile) await expect(page.locator('#menu')).toHaveAccessibleName('Open menu');
    await page.locator('#lang').click();
    await expect(page.locator('#titulo')).toHaveText('Resultados con procedencia');
    await expect(page.locator('#c-filters')).toContainText('Solo fallos');
  });

  test('en inglés ninguna frase propia del config queda en español', async ({ page }) => {
    await page.locator('#lang').click();
    await expect(page.locator('#b-case h3')).not.toHaveText(data.project_b.case_study.title);
    await expect(page.locator('#b-case')).not.toContainText(data.project_b.case_study.body);
    await expect(page.locator('#bridge-panel')).not.toContainText(data.project_c.bridge.note);
    for (const limit of data.limits as string[]) {
      await expect(page.locator('#limits-list'), `sin traducir: ${limit}`).not.toContainText(limit);
    }
  });

  test('el idioma elegido se recuerda al recargar', async ({ page }) => {
    await page.locator('#lang').click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#titulo')).toHaveText('Results with provenance');
    await expect(page.locator('#b-runs .run-card')).toHaveCount(data.project_b.runs.length);
  });

  test.describe('navegador en inglés', () => {
    test.use({ locale: 'en-US' });
    test('arranca en inglés, con cifras en formato inglés', async ({ page }) => {
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('#titulo')).toHaveText('Results with provenance');
      await expect(page.locator('#c-summary')).toContainText('Pass rate');
      await expect(page.locator('#c-summary')).toContainText(`${data.project_c.evaluations[0].pass_rate}%`);
    });

    test('sin violaciones de accesibilidad en inglés', async ({ page }) => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  });
});
