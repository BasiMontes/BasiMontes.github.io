import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Pruebas de la propia web. Cada una protege algo que, si se rompe, nadie lo notaría a simple vista.
// La web elige el idioma según el navegador: se fija el español para que los textos sean los de las pruebas.
test.use({ locale: 'es-ES' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

// La portada simula una ejecución de tests (con un fallo que se recupera). Para medir la página
// en su estado final, y no a mitad de la animación, se espera a que termine la suite.
// La simulación dura unos 6 s, más que el tiempo de espera por defecto (5 s).
const suiteTerminada = (page: import('@playwright/test').Page) =>
  expect(page.locator('#sum-r')).toContainText('9/9 pasan', { timeout: 15_000 });

test('muestra el nombre y el puesto', async ({ page }) => {
  await expect(page).toHaveTitle(/Basilio Montes/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Basilio Montes');
  await expect(page.locator('.tag')).toContainText('QA Engineer');
});

test('cada enlace interno lleva a una sección que existe', async ({ page }) => {
  const hrefs = await page.locator('a[href^="#"]').evaluateAll((links) =>
    links.map((a) => a.getAttribute('href')!),
  );
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of new Set(hrefs)) {
    await expect(page.locator(href), `no existe el destino de ${href}`).toHaveCount(1);
  }
});

// Decisión: no se comprueba que LinkedIn o GitHub respondan, porque bloquean peticiones
// automáticas y la prueba fallaría por motivos ajenos a la web. Se comprueba lo que sí depende de mí:
// que los enlaces externos usen https y abran en otra pestaña de forma segura.
test('los enlaces externos usan https y abren de forma segura', async ({ page }) => {
  const external = page.locator('a[href^="http"]');
  const count = await external.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const link = external.nth(i);
    const href = await link.getAttribute('href');
    expect(href, 'enlace sin https').toMatch(/^https:\/\//);
    await expect(link, `${href} debe abrir en otra pestaña`).toHaveAttribute('target', '_blank');
    await expect(link, `${href} debe llevar rel="noopener"`).toHaveAttribute('rel', /noopener/);
  }
});

test('todos los botones de email llevan a la misma dirección válida', async ({ page }) => {
  const hrefs = await page.locator('a[href^="mailto:"]').evaluateAll((links) =>
    links.map((a) => a.getAttribute('href')!),
  );
  expect(hrefs.length).toBeGreaterThan(0);
  expect(new Set(hrefs).size, 'hay direcciones de email distintas en la página').toBe(1);
  expect(hrefs[0]).toMatch(/^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}$/);
});

test('los botones "Contactar" llevan al contacto y abren un correo a la dirección de Gmail', async ({ page }) => {
  const buttons = page.getByRole('link', { name: 'Contactar' });
  await expect(buttons).toHaveCount(2);
  // El de la portada baja a la sección de contacto; el de la sección abre el correo.
  await expect(page.locator('.hero').getByRole('link', { name: 'Contactar' })).toHaveAttribute('href', '#contacto');
  await expect(page.locator('#contacto').getByRole('link', { name: 'Contactar' })).toHaveAttribute(
    'href',
    'mailto:basilio.montescastano@gmail.com',
  );
});

test('cada reto tiene un estado reconocible y enlaza a su repositorio en GitHub', async ({ page }) => {
  const retos = page.locator('#proj details.rr');
  expect(await retos.count()).toBeGreaterThan(0);
  for (const reto of await retos.all()) {
    await expect(reto.locator('.st')).toContainText('PASS');
    await expect(reto.locator('a[href^="https://github.com/BasiMontes/"]')).toHaveCount(1);
  }
  // Como mucho un reto pendiente: es la regla del portfolio.
  expect(await page.locator('#proj .rr.wait').count()).toBeLessThanOrEqual(1);
});

test('el reto del Dojo se abre desde la portada y lleva a su caso completo', async ({ page }) => {
  await page.locator('#proj details.rr', { hasText: 'Menú sin alérgenos' }).locator('summary').click();
  await page.getByRole('link', { name: 'Leer el caso completo' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Menú semanal seguro para alérgicos');
});

test('el menú lleva a la página de Resultados', async ({ page, isMobile }) => {
  if (isMobile) await page.locator('#menu').click();
  await expect(page.locator('#nav').getByRole('link', { name: 'Resultados' })).toHaveAttribute('href', 'resultados.html');
});

test('el menú marca la sección que se está viendo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'en móvil el menú está plegado');
  await page.evaluate(() => document.getElementById('formacion')!.scrollIntoView({ block: 'center' }));
  await expect(page.locator('#nav a[href="#formacion"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#nav a[aria-current]')).toHaveCount(1);
});

test('el enlace de la cabecera conserva su nombre accesible', async ({ page }) => {
  await expect(page.locator('a.me')).toHaveAccessibleName(/Basilio Montes/);
});

test('"Volver arriba" lleva al principio de la página', async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('link', { name: 'Volver arriba' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('la duración del puesto actual se calcula sola', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-15T10:00:00'));
  await page.reload();
  // De octubre de 2023 a marzo de 2027, contando ambos meses: 3 años y 6 meses.
  await expect(page.locator('details.cur .dur')).toHaveText('3 años 6 meses');
});

test('en móvil, el menú se abre, lleva a la sección y se cierra', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'el menú desplegable solo existe en móvil');
  const button = page.getByRole('button', { name: /menú/i });
  await expect(page.locator('#site-nav')).toBeHidden();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#site-nav').getByRole('link', { name: 'Formación' }).click();
  await expect(page.locator('#site-nav')).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#formacion')).toBeInViewport();
});

test('el selector de idioma cambia el idioma de la página', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('button', { name: /ES · EN/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Get in touch' }).first()).toBeVisible();
});

test.describe('la traza de la página', () => {
  test('lleva la etiqueta de simulación, porque sus tiempos no son medidos', async ({ page }) => {
    await expect(page.locator('#trace')).toContainText('simulado');
  });

  test('pulsar una marca lleva a su sección', async ({ page }) => {
    await page.getByRole('button', { name: 'Ir a Retos' }).click();
    await expect(page.locator('#retos')).toBeInViewport();
  });

  test('se maneja con el teclado: End lleva al final y Home al principio', async ({ page }) => {
    const slider = page.getByRole('slider');
    await slider.focus();
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuenow', '100');
    await page.keyboard.press('Home');
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
  });

  test('en móvil se recoge al bajar y se despliega al tocarla', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'solo se recoge en móvil');
    const trace = page.locator('#trace');
    await expect(trace).not.toHaveClass(/min/);
    await page.evaluate(() => window.scrollBy(0, 600));
    await expect(trace).toHaveClass(/min/);
    await trace.tap({ position: { x: 150, y: 20 } });
    await expect(trace).not.toHaveClass(/min/);
  });
});

test('el fallo de la portada se recupera y la suite termina en verde', async ({ page }) => {
  await expect(page.locator('body')).toHaveClass(/is-flaky/);
  await suiteTerminada(page);
  await expect(page.locator('#sum-r')).toContainText('1 flaky detectado y arreglado');
  await expect(page.locator('body')).not.toHaveClass(/is-flaky/);
  await expect(page.locator('#list li', { hasText: 'retry 1' })).toHaveCount(1);
});

test('las secciones salen al subir y vuelven a entrar al bajar', async ({ page }) => {
  test.skip(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'sin movimiento no se ocultan');
  const debajoVisibles = () =>
    page.evaluate(
      () => [...document.querySelectorAll('.rv.on')].filter((e) => e.getBoundingClientRect().top > innerHeight).length,
    );
  await page.evaluate(() => document.getElementById('aptitudes')!.scrollIntoView());
  await expect.poll(() => page.locator('.rv.on').count()).toBeGreaterThan(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(debajoVisibles).toBe(0);
});

test('modo codegen: al pasar el cursor por un elemento muestra su locator', async ({ page, isMobile }) => {
  test.skip(isMobile, 'el cursor solo existe con ratón');
  await page.locator('#pick').click();
  await page.locator('#aptitudes h2').hover();
  await expect(page.locator('#pk-tip')).toContainText("getByRole('heading'");
});

test('no hay scroll horizontal', async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'la página es más ancha que la pantalla').toBeLessThanOrEqual(0);
});

for (const tema of ['light', 'dark']) {
  test(`pasa la revisión de accesibilidad WCAG 2.2 AA en tema ${tema}`, async ({ page }) => {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, tema);
    await suiteTerminada(page);
    // Se muestran todas las secciones: axe no puede medir el contraste de lo que aún está invisible.
    await page.evaluate(() => {
      document.querySelectorAll('.rv, h2.sp, .kicker').forEach((e) => e.classList.add('on'));
      document.querySelectorAll('details').forEach((d) => { d.open = true; });
    });
    await page.waitForTimeout(1200);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('respeta a quien prefiere menos movimiento', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  const opacidad = await page.locator('.rv').first().evaluate((el) => getComputedStyle(el).opacity);
  expect(opacidad).toBe('1');
  // Sin movimiento no hay cursor propio: se conserva el del sistema.
  await expect(page.locator('html')).not.toHaveClass(/has-ring/);
});

test.describe('página del proyecto del Dojo', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/fresco-qa.html');
  });

  test('los enlaces externos usan https y abren de forma segura', async ({ page }) => {
    const external = await page.locator('a[href^="http"]').all();
    expect(external.length).toBeGreaterThan(0);
    for (const link of external) {
      await expect(link).toHaveAttribute('href', /^https:\/\//);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noopener/);
    }
  });

  test('no hay scroll horizontal', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'la página es más ancha que la pantalla').toBeLessThanOrEqual(0);
  });

  for (const tema of ['light', 'dark']) {
    test(`pasa la revisión de accesibilidad WCAG 2.2 AA en tema ${tema}`, async ({ page }) => {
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

  test('el botón ES · EN traduce el caso de Fresco y se recuerda al recargar', async ({ page }) => {
    await expect(page.locator('#titulo')).toHaveText('Menú semanal seguro para alérgicos');
    await page.locator('#lang').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#titulo')).toHaveText('Allergy-safe weekly menu');
    await expect(page).toHaveTitle(/Allergy-safe menu/);
    await expect(page.locator('#reflexion')).toHaveText('Personal reflection');
    await expect(page.locator('.persona .pool strong').first()).toHaveText('658');
    await expect(page.locator('.foot-links')).toContainText('Back to top');
    await page.reload();
    await expect(page.locator('#titulo')).toHaveText('Allergy-safe weekly menu');
    await page.locator('#lang').click();
    await expect(page.locator('#titulo')).toHaveText('Menú semanal seguro para alérgicos');
  });

  test('no queda texto sin traducir en la página en inglés', async ({ page }) => {
    await page.locator('#lang').click();
    // Todo lo que tiene traducción cambia; lo que no cambia debe ser un nombre propio, una cifra o una sigla.
    const igual = await page.evaluate(() =>
      [...document.querySelectorAll('[data-en]')].filter((el) => el.innerHTML === (el as HTMLElement).dataset.es && el.textContent!.trim().length > 12)
        .map((el) => el.textContent!.trim()),
    );
    expect(igual).toEqual([]);
    const sinMarcar = await page.evaluate(() => {
      const texto = (el: Element) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(' ').trim();
      return [...document.querySelectorAll('main *, header *, footer *')]
        .filter((el) => !el.closest('[data-en]') && /[áéíóúñ¿¡]|\b(el|la|los|las|de|que|con|por)\b/i.test(texto(el)))
        .map((el) => texto(el).slice(0, 60));
    });
    expect(sinMarcar, 'texto en español sin traducción').toEqual([]);
  });

  test('pasa la revisión de accesibilidad WCAG 2.2 AA en inglés', async ({ page }) => {
    await page.locator('#lang').click();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  // Si la portada cambia el id de una sección, los enlaces de la cabecera de las demás páginas se romperían sin avisar.
  test('los enlaces de la cabecera a la portada apuntan a secciones que existen', async ({ page }) => {
    const hrefs = await page.locator('#site-nav a[href^="index.html#"]').evaluateAll((links) =>
      links.map((a) => a.getAttribute('href')!),
    );
    expect(hrefs.length).toBeGreaterThan(0);
    await page.goto('/');
    for (const href of hrefs) {
      await expect(page.locator(href.replace('index.html', '')), `no existe el destino de ${href}`).toHaveCount(1);
    }
  });
});

test('el tema elegido en la portada se mantiene en las demás páginas', async ({ page }) => {
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const url of ['/fresco-qa.html', '/resultados.html']) {
    await page.goto(url);
    await expect(page.locator('html'), `${url} no respeta el tema oscuro`).toHaveAttribute('data-theme', 'dark');
  }
  await page.locator('#theme').click();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('el idioma elegido en la portada se mantiene en las demás páginas', async ({ page }) => {
  await page.locator('#lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  for (const [url, titulo] of [['/fresco-qa.html', 'Allergy-safe weekly menu'], ['/resultados.html', 'Results with provenance']]) {
    await page.goto(url);
    await expect(page.locator('#titulo'), `${url} no respeta el inglés`).toHaveText(titulo);
  }
  await page.locator('#lang').click();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});
