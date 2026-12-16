/* Renderiza site/resultados/data.json. Sin frameworks y sin innerHTML: todo el
   texto se inserta con textContent para que un artefacto no pueda inyectar HTML. */

const repoB = 'https://github.com/BasiMontes/Agentic-QA-System';
const repoC = 'https://github.com/BasiMontes/AI-Testing-Evaluation';

// El idioma lo fija theme.js (guardado o el del navegador) y se vuelve a pintar al cambiarlo.
const lang = () => window.siteLang.get();
const tr = (es, en) => (lang() === 'en' ? en : es);

const formatCache = {};
function formats() {
  const locale = lang() === 'en' ? 'en-US' : 'es-ES';
  return (formatCache[locale] ??= {
    number: new Intl.NumberFormat(locale),
    decimal: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    fixed: new Intl.NumberFormat(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 }),
    money: new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 6 }),
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }),
  });
}

const statusLabels = () => ({
  executed: tr('Ejecutado', 'Executed'),
  failure_analysis_approved: tr('Diagnóstico aprobado', 'Diagnosis approved'),
});
const stageLabels = () => ({
  execute: tr('Ejecución', 'Execution'),
  diagnose: tr('Diagnóstico', 'Diagnosis'),
});

// Frases que escribí yo en results.config.json (el resto de textos publicados se muestra tal cual,
// en su idioma original). Si una frase cambia en el config y no está aquí, se muestra en español.
const PROSE_EN = {
  'El test que inventó los alérgenos': 'The test that invented the allergens',
  'live-008 ejecutó un spec que declaraba cacahuete y gluten como alérgenos del perfil sin que el requisito los definiera. La ejecución falló y el diagnóstico lo clasificó como defecto del test, no del producto. live-008-r3 corrigió el spec para leer los alérgenos del perfil y la ejecución pasó.':
    "live-008 ran a spec that declared 'cacahuete' and 'gluten' as the profile's allergens without the requirement defining them. The run failed and the diagnosis classified it as a test defect, not a product defect. live-008-r3 fixed the spec to read the allergens from the profile and the run passed.",
  'El adaptador existe en código, pero todavía no hay una puntuación cross-project publicada.':
    'The adapter exists in code, but there is no published cross-project score yet.',
  '30 casos por ejecución: una caída de 1 o 2 casos no alcanza significancia al 95%.':
    '30 cases per run: a drop of 1 or 2 cases does not reach significance at 95%.',
  'La evaluación de C usa un adaptador simulado; no representa a un modelo real.':
    "C's evaluation uses a simulated adapter; it does not represent a real model.",
  'Las ejecuciones de B usan modelos gratuitos; el coste mostrado es 0.':
    "B's runs use free models; the cost shown is 0.",
  'Los artefactos se publican como snapshots en evidence/; runs/ y reports/ no se versionan.':
    'Artifacts are published as snapshots in evidence/; runs/ and reports/ are not versioned.',
};
const prose = (text) => (lang() === 'en' && PROSE_EN[text]) || text;

const byId = (id) => document.getElementById(id);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'hidden') node.hidden = Boolean(value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function link(href, label) {
  return el('a', { href, rel: 'noopener', target: '_blank' }, label);
}

function plural(value, [singular, pluralForm]) {
  return `${value} ${value === 1 ? singular : pluralForm}`;
}

function pct(value) {
  return lang() === 'en' ? `${formats().decimal.format(value)}%` : `${formats().decimal.format(value)} %`;
}

function fixed(value) {
  return formats().fixed.format(value);
}

function pValue(value) {
  if (value > 0 && value < 0.0001) return tr('< 0,0001', '< 0.0001');
  return fixed(value);
}

function duration(ms) {
  if (ms >= 1000) return `${formats().decimal.format(ms / 1000)} s`;
  return `${formats().number.format(Math.round(ms))} ms`;
}

function money(value) {
  return lang() === 'en' ? `$${formats().money.format(value)}` : `${formats().money.format(value)} $`;
}

function badge(label, kind) {
  return el('span', { class: `badge badge-${kind}` }, label);
}

function snapshot(data) {
  const target = byId('snapshot');
  const bRun = data.project_b.runs[0];
  const evaluation = data.project_c.evaluations[0];
  const dirty = tr(' (modificado)', ' (modified)');
  const items = [
    ['Snapshot', formats().date.format(new Date(data.generated_at)) + ' UTC'],
    [tr('Esquema', 'Schema'), `v${data.schema_version}`],
    [tr('Proyecto B', 'Project B'), `${bRun.source.repo} · ${bRun.source.commit}${bRun.source.dirty ? dirty : ''}`],
    [tr('Proyecto C', 'Project C'), `${evaluation.source.repo} · ${evaluation.source.commit}${evaluation.source.dirty ? dirty : ''}`],
  ];
  target.replaceChildren(
    ...items.map(([term, value]) => el('div', {}, [el('dt', {}, term), el('dd', {}, value)])),
  );
  target.hidden = false;
}

function pipeline(run) {
  const target = byId('b-pipeline');
  const stages = [
    ['01', tr('Requisito', 'Requirement'), run.requirement.id],
    ['02', tr('Escenarios', 'Scenarios'), `${run.scenarios.length} (${run.selected_scenarios.length} ${tr('seleccionados', 'selected')})`],
    ['03', 'Plan', plural(run.plan.length, tr(['caso', 'casos'], ['case', 'cases']))],
    ['04', 'Specs', plural(run.specs.length, tr(['archivo', 'archivos'], ['file', 'files']))],
    ['05', tr('Ejecución', 'Execution'), run.execution.passed ? tr('verde', 'green') : `exit ${run.execution.exit_code}`],
    ['06', tr('Diagnóstico', 'Diagnosis'), run.diagnosis ? plural(run.diagnosis.findings.length, tr(['hallazgo', 'hallazgos'], ['finding', 'findings'])) : tr('sin fallo', 'no failure')],
  ];
  target.replaceChildren(
    ...stages.map(([step, label, value]) =>
      el('li', {}, [el('span', { class: 'step' }, step), el('strong', {}, label), el('span', { class: 'value' }, value)]),
    ),
  );
}

function runCard(run) {
  const failed = !run.execution.passed;
  const reportUrl = run.source.url.replace('/tree/', '/blob/') + '/report.md';
  return el('article', { class: 'run-card card', 'data-run': run.id, 'data-status': failed ? 'failed' : 'passed' }, [
    el('div', { class: 'run-head' }, [
      el('h3', {}, run.id),
      badge(failed ? tr('Ejecución roja', 'Red run') : tr('Ejecución verde', 'Green run'), failed ? 'bad' : 'ok'),
    ]),
    el('p', { class: 'run-meta' }, `${run.models.join(', ')} · ${plural(run.calls, tr(['llamada', 'llamadas'], ['call', 'calls']))} · ${formats().number.format(run.tokens)} tokens · ${money(run.cost_usd)} · ${duration(run.latency_ms)}`),
    el('p', { class: 'run-meta' }, `${tr('Estado', 'Status')}: ${statusLabels()[run.status] ?? run.status} · ${tr('etapa', 'stage')}: ${stageLabels()[run.stage] ?? run.stage}`),
    el('p', { class: 'summary', lang: 'en' }, `${run.requirement.title}: ${run.requirement.summary}`),
    el('dl', {}, [
      el('div', {}, [el('dt', {}, tr('Escenarios', 'Scenarios')), el('dd', {}, run.scenarios.length)]),
      el('div', {}, [el('dt', {}, 'Plan'), el('dd', {}, run.plan.length)]),
      el('div', {}, [el('dt', {}, 'Specs'), el('dd', {}, run.specs.length)]),
    ]),
    el('p', { class: 'run-meta' }, `${tr('Ejecución', 'Execution')}: ${run.execution.passed ? tr('verde', 'green') : tr('roja', 'red')} · exit ${run.execution.exit_code} · ${duration(run.execution.duration_ms)}`),
    run.diagnosis
      ? el('p', { class: 'summary' }, `${tr('Diagnóstico', 'Diagnosis')}: ${run.diagnosis.findings.map((finding) => finding.category).join(', ')}`)
      : null,
    el('div', { class: 'links' }, [link(reportUrl, tr('Ver reporte', 'View report')), link(run.source.url, tr('Ver artefactos', 'View artifacts'))]),
  ]);
}

function caseStudy(data) {
  const target = byId('b-case');
  const study = data.project_b.case_study;
  const failed = data.project_b.runs.find((run) => run.id === study.failed_run);
  const passed = data.project_b.runs.find((run) => run.id === study.passed_run);
  const finding = failed?.diagnosis?.findings?.[0];
  const children = [el('h3', {}, prose(study.title)), el('p', {}, prose(study.body))];

  if (finding) {
    const evidence = finding.evidence.map((item) => item.text).join('\n');
    children.push(
      el('div', { class: 'finding' }, [
        el('div', {}, [badge(finding.category, 'bad'), el('span', { class: 'run-meta' }, ` · ${finding.test}`)]),
        el('blockquote', { lang: 'en' }, finding.summary),
        finding.premises.length
          ? el('p', { class: 'premise' }, [
              tr('Premisa no verificada: ', 'Unverified premise: '),
              ...finding.premises.flatMap((premise, index) => [
                index ? '; ' : '',
                el('span', { lang: 'en' }, `${premise.claim} (${tr('fuente', 'source')}: ${premise.source})`),
              ]),
            ])
          : null,
        evidence ? el('pre', { tabindex: '0', lang: 'en' }, el('code', {}, evidence)) : null,
        finding.evidence.some((item) => item.truncated)
          ? el('p', { class: 'truncated' }, tr('La evidencia publicada está recortada.', 'The published evidence is truncated.'))
          : null,
      ]),
    );
  }

  const links = [];
  if (failed) links.push(link(failed.source.url.replace('/tree/', '/blob/') + '/report.md', `${tr('Reporte', 'Report')} ${failed.id}`));
  if (passed) links.push(link(passed.source.url.replace('/tree/', '/blob/') + '/report.md', `${tr('Reporte', 'Report')} ${passed.id}`));
  children.push(el('div', { class: 'links' }, links));
  target.replaceChildren(...children);
}

function metric(term, value, hint) {
  return el('dl', { class: 'metric card' }, [
    el('dt', {}, term),
    el('dd', {}, [String(value), hint ? el('span', { class: 'hint' }, hint) : null]),
  ]);
}

function evaluationSummary(evaluation) {
  const target = byId('c-summary');
  const hint = evaluation.simulated ? tr('Adaptador simulado', 'Simulated adapter') : tr('Ejecución real', 'Real run');
  target.replaceChildren(
    metric('Pass rate', pct(evaluation.pass_rate), hint),
    metric(tr('Casos', 'Cases'), evaluation.total_cases, `${evaluation.passed} ${tr('pasan', 'pass')} · ${evaluation.failed} ${tr('fallan', 'fail')}`),
    metric(tr('Latencia media', 'Average latency'), duration(evaluation.average_latency_ms), evaluation.adapter),
    metric(tr('Dimensiones', 'Dimensions'), evaluation.dimensions.length, evaluation.label),
  );
}

function dimensions(evaluation) {
  const target = byId('c-dimensions');
  target.replaceChildren(
    ...evaluation.dimensions.map((dimension) =>
      el('div', { class: 'dimension' }, [
        el('span', { class: 'name' }, dimension.name),
        el('progress', {
          max: dimension.cases,
          value: dimension.passed,
          'aria-label': `${dimension.name}: ${dimension.passed} ${tr('de', 'of')} ${dimension.cases} ${tr('casos', 'cases')}`,
        }),
        el('span', { class: 'rate' }, `${pct(dimension.pass_rate)} · ${dimension.passed}/${dimension.cases}`),
      ]),
    ),
  );
}

function caseDetail(row) {
  const details = el('details', {}, [
    el('summary', {}, `${tr('Ver', 'View')} ${plural(row.failed_checks.length, tr(['check fallado', 'checks fallados'], ['failed check', 'failed checks']))}`),
    el('ul', {}, row.failed_checks.map((check) =>
      el('li', {}, [
        el('strong', {}, check.name),
        ': ',
        el('span', { lang: 'es' }, check.detail),
        check.evidence ? el('code', { lang: 'en' }, check.evidence) : null,
        check.truncated ? el('span', { class: 'truncated' }, tr(' Texto recortado.', ' Text truncated.')) : null,
      ]),
    )),
  ]);
  return el('tr', { class: 'detail-row', 'data-detail': row.case_id }, [
    el('td', { colspan: '5' }, details),
  ]);
}

function casesTable(evaluation) {
  const body = byId('c-cases-body');
  const rows = [];
  for (const row of evaluation.cases) {
    rows.push(
      el('tr', {
        'data-case': row.case_id,
        'data-dimension': row.dimension,
        'data-status': row.passed ? 'passed' : 'failed',
      }, [
        el('td', {}, row.case_id),
        el('td', {}, row.dimension),
        el('td', {}, badge(row.passed ? tr('Pasa', 'Pass') : tr('Falla', 'Fail'), row.passed ? 'ok' : 'bad')),
        el('td', { class: 'num col-latency' }, duration(row.latency_ms)),
        el('td', {}, row.failed_checks.length ? plural(row.failed_checks.length, tr(['fallo', 'fallos'], ['failure', 'failures'])) : '—'),
      ]),
    );
    if (!row.passed && row.failed_checks.length) rows.push(caseDetail(row));
  }
  body.replaceChildren(...rows);
}

function filters(evaluation) {
  const target = byId('c-filters');
  const count = byId('c-count');
  let activeDimension = 'all';
  let onlyFailures = false;
  const total = evaluation.cases.length;

  const buttons = [
    el('button', { type: 'button', class: 'filter-btn', 'data-dimension': 'all', 'aria-pressed': 'true' }, tr('Todas', 'All')),
    ...evaluation.dimensions.map((dimension) =>
      el('button', { type: 'button', class: 'filter-btn', 'data-dimension': dimension.name, 'aria-pressed': 'false' }, dimension.name),
    ),
  ];
  const statusButton = el('button', { type: 'button', class: 'filter-btn', 'aria-pressed': 'false' }, tr('Solo fallos', 'Failures only'));

  function apply() {
    let visible = 0;
    for (const row of document.querySelectorAll('#c-cases-body tr[data-case]')) {
      const matchesDimension = activeDimension === 'all' || row.dataset.dimension === activeDimension;
      const matchesStatus = !onlyFailures || row.dataset.status === 'failed';
      const show = matchesDimension && matchesStatus;
      row.hidden = !show;
      const detail = document.querySelector(`#c-cases-body tr[data-detail="${CSS.escape(row.dataset.case)}"]`);
      if (detail) detail.hidden = !show;
      if (show) visible += 1;
    }
    count.textContent = `${visible} ${tr('de', 'of')} ${total} ${tr('casos', 'cases')}`;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.dimension === activeDimension));
    }
    statusButton.setAttribute('aria-pressed', String(onlyFailures));
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      activeDimension = button.dataset.dimension;
      apply();
    });
  }
  statusButton.addEventListener('click', () => {
    onlyFailures = !onlyFailures;
    apply();
  });

  target.replaceChildren(...buttons, el('span', { class: 'filter-sep', 'aria-hidden': 'true' }), statusButton);
  count.textContent = `${total} ${tr('de', 'of')} ${total} ${tr('casos', 'cases')}`;
}

function decisionLabel(decision) {
  if (decision === 'block') return [tr('Bloquea el merge', 'Blocks the merge'), 'bad'];
  if (decision === 'warn') return [tr('Aviso, no bloquea', 'Warning, does not block'), 'warn'];
  return ['CI OK', 'ok'];
}

function gate(gateData) {
  const target = byId('gate-panel');
  const [label, kind] = decisionLabel(gateData.decision);
  const delta = `${gateData.delta_points > 0 ? '+' : ''}${formats().decimal.format(gateData.delta_points)} pp`;

  const side = (title, sideData) =>
    el('div', { class: 'gate-side' }, [
      el('h3', {}, title),
      el('p', { class: 'value' }, pct(sideData.pass_rate)),
      el('p', {}, `${sideData.name} · ${sideData.passed}/${sideData.total} ${tr('casos', 'cases')}`),
      el('p', {}, `${tr('IC', 'Interval')} ${fixed(sideData.ci[0])} – ${fixed(sideData.ci[1])}`),
    ]);

  target.replaceChildren(
    el('div', { class: 'gate-grid' }, [
      side('Baseline', gateData.baseline),
      el('div', { class: 'gate-verdict' }, [
        el('span', { class: 'delta' }, delta),
        badge(label, kind),
        el('p', {}, `p = ${pValue(gateData.z_test.p_value)}`),
      ]),
      side(tr('Nuevo', 'New'), gateData.new),
    ]),
    el('dl', { class: 'gate-stats' }, [
      el('div', {}, [el('dt', {}, tr('Confianza', 'Confidence')), el('dd', {}, pct(gateData.confidence_level * 100))]),
      el('div', {}, [el('dt', {}, tr('p-valor', 'p-value')), el('dd', {}, pValue(gateData.z_test.p_value))]),
      el('div', {}, [el('dt', {}, 'z'), el('dd', {}, fixed(gateData.z_test.z_score))]),
      el('div', {}, [el('dt', {}, tr('IC de la diferencia', 'Difference interval')), el('dd', {}, `${fixed(gateData.z_test.ci[0])} – ${fixed(gateData.z_test.ci[1])}`)]),
      el('div', {}, [el('dt', {}, tr('Regresiones', 'Regressions')), el('dd', {}, gateData.regressions)]),
      el('div', {}, [el('dt', {}, tr('Mejoras', 'Improvements')), el('dd', {}, gateData.improvements)]),
    ]),
    el('p', { class: 'explain' }, tr('La decisión no sale del número de regresiones: sale del test z. Una regresión individual puede ser real y no alcanzar significancia con esta muestra; el gate la muestra, pero no bloquea por ella.', 'The decision does not come from the number of regressions: it comes from the z-test. An individual regression can be real and still not reach significance with this sample; the gate shows it but does not block on it.')),
    el('table', { class: 'data-table decision-table' }, [
      el('caption', {}, tr('Cómo decide el gate', 'How the gate decides')),
      el('thead', {}, el('tr', {}, [
        el('th', { scope: 'col' }, tr('Situación', 'Situation')),
        el('th', { scope: 'col' }, tr('Código de salida', 'Exit code')),
        el('th', { scope: 'col' }, tr('Efecto', 'Effect')),
      ])),
      el('tbody', {}, [
        el('tr', {}, [el('td', {}, tr('Sin regresiones', 'No regressions')), el('td', {}, '0'), el('td', {}, 'CI OK')]),
        el('tr', {}, [el('td', {}, tr('Regresiones no significativas', 'Non-significant regressions')), el('td', {}, '0'), el('td', {}, tr('CI OK con advertencia', 'CI OK with a warning'))]),
        el('tr', {}, [el('td', {}, tr('Caída de pass_rate significativa', 'Significant pass_rate drop')), el('td', {}, '1'), el('td', {}, tr('Bloquea el merge', 'Blocks the merge'))]),
      ]),
    ]),
    el('p', { class: 'links' }, link(gateData.source.url, tr('Ver el reporte del gate', 'View the gate report'))),
  );
}

function bridge(bridgeData) {
  const target = byId('bridge-panel');
  target.replaceChildren(
    el('dl', {}, [
      el('div', {}, [el('dt', {}, tr('Adaptador', 'Adapter')), el('dd', {}, el('code', {}, bridgeData.adapter))]),
      el('div', {}, [el('dt', {}, tr('Contrato', 'Contract')), el('dd', {}, el('code', {}, bridgeData.contract))]),
    ]),
    el('p', { class: 'note' }, prose(bridgeData.note)),
    el('p', { class: 'links' }, link(bridgeData.source.url, tr('Ver el adaptador', 'View the adapter'))),
  );
}

function limits(limitsData) {
  byId('limits-list').replaceChildren(...limitsData.map((limit) => el('li', {}, prose(limit))));
}

function sources(data) {
  const all = [
    ...data.project_b.runs.map((run) => run.source),
    ...data.project_c.evaluations.map((evaluation) => evaluation.source),
    data.project_c.gate.source,
    data.project_c.bridge.source,
  ];
  const unique = [...new Map(all.map((source) => [source.url, source])).values()];
  unique.sort((a, b) => `${a.repo}${a.path}`.localeCompare(`${b.repo}${b.path}`));
  byId('sources-body').replaceChildren(
    ...unique.map((source) =>
      el('tr', {}, [
        el('td', {}, source.repo),
        el('td', {}, el('code', {}, source.commit + (source.dirty ? ' +' : ''))),
        el('td', {}, el('code', {}, source.path)),
        el('td', {}, link(source.url, tr('Abrir', 'Open'))),
      ]),
    ),
  );
}

let current = null; // { data } o { error }: lo que hay pintado, para repintarlo al cambiar de idioma

function render(data) {
  current = { data };
  snapshot(data);
  const run = data.project_b.runs[0];
  pipeline(run);
  byId('b-runs').replaceChildren(...data.project_b.runs.map(runCard));
  caseStudy(data);

  const evaluation = data.project_c.evaluations[0];
  evaluationSummary(evaluation);
  dimensions(evaluation);
  casesTable(evaluation);
  filters(evaluation);

  gate(data.project_c.gate);
  bridge(data.project_c.bridge);
  limits(data.limits);
  sources(data);

  for (const section of document.querySelectorAll('[data-requires-data]')) section.hidden = false;
}

function showError(error) {
  current = { error };
  for (const section of document.querySelectorAll('[data-requires-data]')) section.hidden = true;
  byId('snapshot').hidden = true;
  const box = byId('data-error');
  box.replaceChildren(
    el('strong', {}, tr('No se pudo cargar la evidencia.', 'The evidence could not be loaded.')),
    el('p', {}, tr(`El navegador no pudo leer resultados/data.json (${error.message}). La página no muestra cifras parciales.`, `The browser could not read resultados/data.json (${error.message}). The page does not show partial figures.`)),
    el('p', {}, [link(repoB, 'Agentic QA System'), ' · ', link(repoC, 'AI Testing & Evaluation')]),
  );
  box.hidden = false;
}

async function init() {
  try {
    const response = await fetch('resultados/data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    render(await response.json());
  } catch (error) {
    showError(error);
  }
}

window.siteLang.onChange(() => {
  if (current?.data) render(current.data);
  else if (current?.error) showError(current.error);
});

init();
