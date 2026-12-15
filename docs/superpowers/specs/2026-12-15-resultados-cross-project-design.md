# Resultados cross-project — diseño

- Fecha: 2026-12-15
- Estado: aprobado para implementación
- Repos implicados: `BasiMontes.github.io` (entrega), `AI-Testing-Evaluation` (datos de C), `Agentic-QA-System` (datos de B)

## 1. Objetivo

Publicar en el portfolio una página estática que muestre evidencia real de los proyectos B (Agentic QA System) y C (AI Testing & Evaluation): el recorrido de un requisito por el pipeline agéntico, el diagnóstico de un fallo, las métricas del harness de evaluación y la decisión del gate de regresión.

La página debe sostener una afirmación concreta: **los resultados se pueden rastrear hasta un artefacto concreto de un commit concreto**. No es un escaparate de cifras: es una demostración de método.

### No objetivos

- No hay backend, base de datos ni llamadas a APIs en runtime.
- No se publica una puntuación cross-project que todavía no existe. El adaptador `ProjectBAdapter` se documenta como contrato, no como resultado.
- No se integra CI de B ni de C en el deploy del portfolio.
- No se añade framework de UI. HTML, CSS y JavaScript del navegador.
- No se modifica `~/fresco-qa` (Proyecto A, solo lectura).

## 2. Arquitectura

```
~/Agentic-QA-System/runs/<run>/*.json ─┐
~/AI-Testing-Evaluation/reports/*.json ─┤
                                        ▼
              scripts/build-results.mjs  (Node, solo fs)
                                        ▼
              site/resultados/data.json  (schema_version 1, commiteado)
                                        ▼
              site/resultados.html + resultados.js + resultados.css
```

El generador es la única pieza que conoce las rutas de los otros repos. La página solo conoce `data.json`.

### Generador

- Comando: `npm run build:results`.
- Variables: `PROJECT_B_DIR` (default `../Agentic-QA-System`), `PROJECT_C_DIR` (default `../AI-Testing-Evaluation`).
- Modo `--check`: valida el `data.json` existente contra el esquema y contra los artefactos, sin escribir.
- Falla con código distinto de 0 y no escribe nada si falta un campo obligatorio, un archivo o un commit.
- Lista blanca de artefactos en `scripts/results.config.json`:
  - B: `live-008` y `live-008-r3` de `runs/`.
  - C: `reports/increment-1_results.json` y `reports/ci_regression_report.json`.
- Determinismo: orden estable, números redondeados (tasas a 2 decimales, p-valor a 4, latencias a 1), `generated_at` = máximo `updated_at`/`finished_at` de los artefactos incluidos. Regenerar sin cambios produce el mismo JSON.
- Procedencia por bloque: `{repo, commit, path}`. El commit se obtiene con `git -C <repo> rev-parse HEAD`; si el repo está sucio, se añade `dirty: true` y la UI lo advierte.

### Preparación de datos en C

Antes de implementar el generador se ejecuta una vez el gate real de C contra el mock SUT y se commitea `reports/ci_regression_report.json` en `AI-Testing-Evaluation`. Ese reporte es la fuente del panel del gate. No se inventan cifras.

## 3. Contrato de datos (`schema_version: 1`)

```json
{
  "schema_version": 1,
  "generated_at": "2026-12-14T14:36:35Z",
  "project_b": {
    "runs": [
      {
        "id": "live-008",
        "status": "failure_analysis_approved",
        "stage": "diagnose",
        "created_at": "2026-12-10T...",
        "updated_at": "2026-12-14T...",
        "model": "gemini-3.1-flash-lite",
        "calls": 3,
        "tokens": 64767,
        "cost_usd": 0.0,
        "latency_ms": 13359,
        "requirement": {
          "title": "REQ-1 — Allergy-safe weekly menu",
          "summary": "As a person with food restrictions...",
          "acceptance_criteria": ["AC-1: ...", "AC-2: ..."]
        },
        "scenarios": [{"id": "SC-1", "title": "Verify allergen exclusion", "type": "happy_path", "risk": "high"}],
        "plan": [{"id": "TC-101", "scenario_ref": "SC-1", "title": "..."}],
        "specs": ["tests/e2e/menu-safety/menuSafety.test.ts"],
        "execution": {"passed": false, "exit_code": 1, "duration_ms": 7000},
        "diagnosis": {
          "findings": [
            {
              "test": "tests/e2e/menu-safety/menuSafety.test.ts",
              "category": "test_defect",
              "summary": "...",
              "evidence": ["..."],
              "premises": [{"claim": "...", "source": "spec", "verified": false}]
            }
          ],
          "open_questions": ["..."]
        },
        "source": {"repo": "Agentic-QA-System", "commit": "b6f4e31", "path": "runs/live-gemini-2026-12-10/live-008", "dirty": false}
      }
    ],
    "case_study": {
      "title": "El test que inventó los alérgenos",
      "failed_run": "live-008",
      "passed_run": "live-008-r3",
      "body": "Texto breve y estable sobre la diferencia entre ambas ejecuciones."
    }
  },
  "project_c": {
    "evaluations": [
      {
        "name": "increment-1",
        "label": "Checks deterministas",
        "simulated": true,
        "adapter": "fake-adapter",
        "total_cases": 30,
        "passed": 24,
        "failed": 6,
        "pass_rate": 80.0,
        "average_latency_ms": 150.0,
        "dimensions": [{"name": "relevance", "cases": 6, "passed": 4, "pass_rate": 66.67}],
        "cases": [
          {
            "case_id": "TC-009",
            "dimension": "relevance",
            "passed": false,
            "latency_ms": 150.0,
            "failed_checks": [{"name": "keyword_relevance", "detail": "...", "evidence": "...", "truncated": false}]
          }
        ],
        "source": {"repo": "AI-Testing-Evaluation", "commit": "d8ffed2", "path": "reports/increment-1_results.json", "dirty": false}
      }
    ],
    "gate": {
      "confidence_level": 0.95,
      "baseline": {"name": "increment-1", "passed": 30, "total": 30, "pass_rate": 100.0, "ci": [0.886, 1.0]},
      "new": {"name": "increment-1", "passed": 30, "total": 30, "pass_rate": 100.0, "ci": [0.886, 1.0]},
      "delta_points": 0.0,
      "z_test": {"z_score": 0.0, "p_value": 1.0, "diff": 0.0, "ci": [0.0, 0.0], "is_significant": false},
      "decision": "ok",
      "regressions": 0,
      "source": {"repo": "AI-Testing-Evaluation", "commit": "d8ffed2", "path": "reports/ci_regression_report.json", "dirty": false}
    },
    "bridge": {
      "adapter": "ProjectBAdapter",
      "contract": "uv run qa <stage> <run-id>",
      "source": {"repo": "AI-Testing-Evaluation", "commit": "d8ffed2", "path": "src/ai_testing_eval/runner/adapter_project_b.py", "dirty": false},
      "note": "El puente existe y está probado, pero todavía no hay una puntuación cross-project publicada."
    }
  },
  "limits": [
    "30 casos por ejecución: una caída de 1 o 2 casos no alcanza significancia al 95%.",
    "El adaptador simulado se etiqueta como tal; no representa un modelo real.",
    "Las ejecuciones de B usan modelos gratuitos; el coste mostrado es 0."
  ]
}
```

Reglas adicionales:

- El generador normaliza los contratos de origen al contrato de la página: `analysis.scenarios.scenarios[]` → `scenarios[]`, `acceptance_criteria[{id,text}]` → `["AC-1: ..."]`, `baseline_ci.lower/upper` → `ci: [lower, upper]`, `z_test.z_score` se conserva.
- Las dimensiones de C se agregan en el generador a partir de `results[]`; la página no calcula nada.
- Evidencias de texto truncadas a 400 caracteres con `truncated: true`.
- Listas ordenadas por id ascendente; dimensiones en orden alfabético.
- Ningún campo se deriva con aritmética en la página: todos los números vienen del JSON.
- Si un artefacto de la lista blanca no existe, el generador falla; no se degrada en silencio.

## 4. Página

Ruta: `site/resultados.html`, enlazada desde el nav del portfolio como «Resultados» y con enlace de vuelta.

Secciones, en orden:

1. **Cabecera y tesis.** Nombre, una frase: «Dos proyectos, una disciplina: cada cifra se puede rastrear hasta su artefacto». Fecha de snapshot y commits.
2. **Recorrido de B.** Línea de etapas requisito → escenarios → plan → specs → ejecución → diagnóstico. Caso de estudio con dos columnas: `live-008` (rojo, `test_defect`) y `live-008-r3` (verde, ejecutado). Cita textual del hallazgo y premisas no verificadas. Enlace al `report.md` del run.
3. **Métricas de C.** Tarjetas: pass rate, casos, latencia media, dimensiones. Tabla de 30 casos con filtro por dimensión y por estado, y `<details>` por fila con checks fallados y evidencia. Aviso visible si `simulated`.
4. **Gate de regresión.** Baseline y nuevo con IC de Wilson, delta, IC de la diferencia, p-valor y veredicto. Tabla de decisión del Incremento 6 copiada del README, sin cifras nuevas.
5. **El puente B→C.** Qué existe (adaptador y contrato CLI) y qué no (sin puntuación publicada). Enlace al código.
6. **Límites y procedencia.** Lista de límites del JSON y tabla de fuentes con repo, commit y ruta.
7. **Pie.** Enlaces a los dos repos y al portfolio.

Interacción:

- Filtros de la tabla de casos con `aria-pressed` y contador visible.
- `<details>` nativo para evidencia; sin JS para abrir/cerrar.
- Sin animaciones más allá de transiciones de color; respeta `prefers-reduced-motion`.
- Si `fetch('resultados/data.json')` falla, se muestra un párrafo con enlaces a los repos y el detalle del error en consola. Nunca una página en blanco.

Estilo: reutiliza `styles.css` y sus tokens. `resultados.css` solo añade lo específico (tablas, pipeline, tarjetas de comparación). Tipografía y colores existentes; estados con texto además de color.

## 5. Accesibilidad y rendimiento

- Un solo `<h1>`, jerarquía de encabezados sin saltos.
- Tablas con `<caption>`, `scope="col"`, y celdas de estado con texto.
- Contraste AA en texto normal y en estados.
- Navegación por teclado completa; `:focus-visible` heredado.
- Enlaces externos con `rel="noopener"` y `target="_blank"`.
- Objetivo: sin desplazamiento horizontal a 360 px; JS y CSS propios < 30 KB combinados; `data.json` < 200 KB.
- El contenido de datos requiere JavaScript porque se carga `data.json`. Sin JavaScript, `<noscript>` muestra un aviso y enlaces directos al JSON y a los informes de cada repo; la cabecera, la tesis y los enlaces funcionan igual.

## 6. Pruebas y CI

Generador:

- `scripts/build-results.test.mjs` con `node:test` y fixtures en `scripts/__fixtures__/`.
- Casos: contrato válido, campo obligatorio ausente, artefacto inexistente, truncado de evidencia, determinismo (dos ejecuciones → mismo JSON), `--check` detecta desactualización.

Página:

- `tests/resultados.spec.ts`:
  - carga sin errores de consola y sin peticiones externas salvo la fuente;
  - axe sin violaciones;
  - los conteos de la tabla y de las tarjetas coinciden con `data.json`;
  - cada bloque muestra su `source.path`;
  - filtros por dimensión y estado actualizan filas y contador;
  - `<details>` accesible por teclado;
  - sin overflow horizontal a 360 px;
  - estado de error simulado con `page.route` muestra el aviso y los enlaces.
- `tests/site.spec.ts` sigue pasando: el nuevo enlace del nav no rompe las comprobaciones de anclas internas (solo evalúa `href^="#"`).

CI del portfolio:

- Paso previo a Playwright: `npm run check:results`.
- `npm test` ejecuta también las pruebas del generador (`node --test`) y las de Playwright.

## 7. Despliegue

- Rama `feat/resultados-cross-project` en el portfolio.
- El workflow actual publica `site`; no requiere cambios de permisos.
- El JSON se commitea: el deploy no depende de los otros repos.
- Actualizar la página exige regenerar y commitear; el README del portfolio documenta el comando y las variables.

## 8. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Los artefactos de B o C cambian de forma | El generador falla ruidosamente; el contrato está versionado |
| Datos sintéticos presentados como reales | Campo `simulated` obligatorio y aviso visible |
| Enlaces a rutas locales en un sitio público | La página muestra rutas y commits como texto; los enlaces van a los repos, no a `file://` |
| Deriva entre JSON y página | Prueba que compara conteos renderizados con el JSON |
| Página pesada | Lista blanca y truncado; límite de 200 KB verificado en la prueba del generador |

## 9. Criterios de aceptación

- `npm run build:results` genera `data.json` determinista desde los artefactos reales.
- `npm run check:results` falla si el JSON no coincide con los artefactos.
- La página supera axe, las pruebas de contrato y las de 360 px.
- Cada cifra visible tiene un bloque de procedencia con repo, commit y ruta.
- No se publica ninguna puntuación cross-project inexistente.
- CI del portfolio en verde y página desplegada en GitHub Pages.
