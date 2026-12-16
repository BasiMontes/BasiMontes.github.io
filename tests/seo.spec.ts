import { test, expect } from '@playwright/test';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const ORIGIN = 'https://basimontes.github.io';
const paginas = readdirSync(path.join(process.cwd(), 'site')).filter((f) => f.endsWith('.html'));
const rutaPublica = (f: string) => (f === 'index.html' ? '/' : `/${f}`);

// Una sola vez por ejecución: no depende del tamaño de pantalla.
test.skip(({ isMobile }) => isMobile, 'los metadatos no cambian con el dispositivo');

for (const fichero of paginas) {
  test.describe(`metadatos de ${fichero}`, () => {
    const ruta = rutaPublica(fichero);
    test.beforeEach(async ({ page }) => { await page.goto(ruta); });

    test('tiene canonical absoluto que apunta a sí misma', async ({ page }) => {
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', ORIGIN + ruta);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', ORIGIN + ruta);
    });

    test('la imagen para compartir es absoluta, existe y mide 1200×630', async ({ page, request }) => {
      const url = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(url, 'og:image debe ser una URL absoluta de la web').toMatch(new RegExp(`^${ORIGIN}/[\\w.-]+\\.png$`));
      const respuesta = await request.get(new URL(url!).pathname);
      expect(respuesta.status()).toBe(200);
      expect(respuesta.headers()['content-type']).toContain('image/png');
      const png = await respuesta.body();
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
      await expect(page.locator('meta[property="og:image:alt"]')).not.toHaveAttribute('content', '');
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    });

    test('los iconos existen, son PNG y no quedan restos del icono SVG antiguo', async ({ page, request }) => {
      const hrefs = await page.locator('link[rel~="icon"], link[rel="apple-touch-icon"]').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
      expect(hrefs.length).toBeGreaterThanOrEqual(3);
      for (const href of hrefs) {
        const respuesta = await request.get('/' + href);
        expect(respuesta.status(), href).toBe(200);
        expect(respuesta.headers()['content-type'], href).toContain('image/png');
      }
      expect(hrefs.join(' ')).not.toContain('.svg');
    });
  });
}

test('el sitemap lista todas las páginas del sitio y nada más', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  expect(urls).toEqual(paginas.map((f) => ORIGIN + rutaPublica(f)).sort());
});

test('robots.txt permite rastrear y apunta al sitemap', async ({ request }) => {
  const texto = await (await request.get('/robots.txt')).text();
  expect(texto).toContain('Allow: /');
  expect(texto).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
});
