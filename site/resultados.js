/* Renderiza site/resultados/data.json. Sin frameworks y sin innerHTML: todo el
   texto se inserta con textContent para que un artefacto no pueda inyectar HTML. */

const repoB = 'https://github.com/BasiMontes/Agentic-QA-System';
const repoC = 'https://github.com/BasiMontes/AI-Testing-Evaluation';

const numberFormat = new Intl.NumberFormat('es-ES');
const decimalFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const fixedFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const moneyFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 6 });
const dateFormat = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });

const statusLabels = {
  executed: 'Ejecutado',
  failure_analysis_approved: 'Diagnóstico aprobado',
};
const stageLabels = {
  execute: 'Ejecución',
  diagnose: 'Diagnóstico',
};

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

function plural(value, singular, pluralForm) {
  return `${value} ${value === 1 ? singular : pluralForm}`;
}

function pct(value) {
  return `${decimalFormat.format(value)} %`;
}

function fixed(value) {
  return fixedFormat.format(value);
}

function pValue(value) {
  if (value > 0 && value < 0.0001) return '< 0,0001';
  return fixed(value);
}

function duration(ms) {
  if (ms >= 1000) return `${decimalFormat.format(ms / 1000)} s`;
  return `${numberFormat.format(Math.round(ms))} ms`;
}

function money(value) {
  return `${moneyFormat.format(value)} $`;
}

function badge(label, kind) {
  return el('span', { class: `badge badge-${kind}` }, label);
}

function snapshot(data) {
  const target = byId('snapshot');
  const bRun = data.project_b.runs[0];
  const evaluation = data.project_c.evaluations[0];
  const items = [
    ['Snapshot', dateFormat.format(new Date(data.generated_at)) + ' UTC'],
    ['Esquema', `v${data.schema_version}`],
    ['Proyecto B', `${bRun.source.repo} · ${bRun.source.commit}${bRun.source.dirty ? ' (modificado)' : ''}`],
    ['Proyecto C', `${evaluation.source.repo} · ${evaluation.source.commit}${evaluation.source.dirty ? ' (modificado)' : ''}`],
  ];
  target.replaceChildren(
    ...items.map(([term, value]) => el('div', {}, [el('dt', {}, term), el('dd', {}, value)])),
  );
  target.hidden = false;
}

function pipeline(run) {
  const target = byId('b-pipeline');
  const stages = [
    ['01', 'Requisito', run.requirement.id],
    ['02', 'Escenarios', `${run.scenarios.length} (${run.selected_scenarios.length} seleccionados)`],
    ['03', 'Plan', plural(run.plan.length, 'caso', 'casos')],
    ['04', 'Specs', plural(run.specs.length, 'archivo', 'archivos')],
    ['05', 'Ejecución', run.execution.passed ? 'verde' : `exit ${run.execution.exit_code}`],
    ['06', 'Diagnóstico', run.diagnosis ? plural(run.diagnosis.findings.length, 'hallazgo', 'hallazgos') : 'sin fallo'],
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
      badge(failed ? 'Ejecución roja' : 'Ejecución verde', failed ? 'bad' : 'ok'),
    ]),
    el('p', { class: 'run-meta' }, `${run.models.join(', ')} · ${plural(run.calls, 'llamada', 'llamadas')} · ${numberFormat.format(run.tokens)} tokens · ${money(run.cost_usd)} · ${duration(run.latency_ms)}`),
    el('p', { class: 'run-meta' }, `Estado: ${statusLabels[run.status] ?? run.status} · etapa: ${stageLabels[run.stage] ?? run.stage}`),
    el('p', { class: 'summary', lang: 'en' }, `${run.requirement.title}: ${run.requirement.summary}`),
    el('dl', {}, [
      el('div', {}, [el('dt', {}, 'Escenarios'), el('dd', {}, run.scenarios.length)]),
      el('div', {}, [el('dt', {}, 'Plan'), el('dd', {}, run.plan.length)]),
      el('div', {}, [el('dt', {}, 'Specs'), el('dd', {}, run.specs.length)]),
    ]),
    el('p', { class: 'run-meta' }, `Ejecución: ${run.execution.passed ? 'verde' : 'roja'} · exit ${run.execution.exit_code} · ${duration(run.execution.duration_ms)}`),
    run.diagnosis
      ? el('p', { class: 'summary' }, `Diagnóstico: ${run.diagnosis.findings.map((finding) => finding.category).join(', ')}`)
      : null,
    el('div', { class: 'links' }, [link(reportUrl, 'Ver reporte'), link(run.source.url, 'Ver artefactos')]),
  ]);
}

function caseStudy(data) {
  const target = byId('b-case');
  const study = data.project_b.case_study;
  const failed = data.project_b.runs.find((run) => run.id === study.failed_run);
  const passed = data.project_b.runs.find((run) => run.id === study.passed_run);
  const finding = failed?.diagnosis?.findings?.[0];
  const children = [el('h3', {}, study.title), el('p', {}, study.body)];

  if (finding) {
    const evidence = finding.evidence.map((item) => item.text).join('\n');
    children.push(
      el('div', { class: 'finding' }, [
        el('div', {}, [badge(finding.category, 'bad'), el('span', { class: 'run-meta' }, ` · ${finding.test}`)]),
        el('blockquote', { lang: 'en' }, finding.summary),
        finding.premises.length
          ? el('p', { class: 'premise' }, [
              'Premisa no verificada: ',
              ...finding.premises.flatMap((premise, index) => [
                index ? '; ' : '',
                el('span', { lang: 'en' }, `${premise.claim} (fuente: ${premise.source})`),
              ]),
            ])
          : null,
        evidence ? el('pre', { tabindex: '0', lang: 'en' }, el('code', {}, evidence)) : null,
        finding.evidence.some((item) => item.truncated)
          ? el('p', { class: 'truncated' }, 'La evidencia publicada está recortada.')
          : null,
      ]),
    );
  }

  const links = [];
  if (failed) links.push(link(failed.source.url.replace('/tree/', '/blob/') + '/report.md', `Reporte ${failed.id}`));
  if (passed) links.push(link(passed.source.url.replace('/tree/', '/blob/') + '/report.md', `Reporte ${passed.id}`));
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
  const hint = evaluation.simulated ? 'Adaptador simulado' : 'Ejecución real';
  target.replaceChildren(
    metric('Pass rate', pct(evaluation.pass_rate), hint),
    metric('Casos', evaluation.total_cases, `${evaluation.passed} pasan · ${evaluation.failed} fallan`),
    metric('Latencia media', duration(evaluation.average_latency_ms), evaluation.adapter),
    metric('Dimensiones', evaluation.dimensions.length, evaluation.label),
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
          'aria-label': `${dimension.name}: ${dimension.passed} de ${dimension.cases} casos`,
        }),
        el('span', { class: 'rate' }, `${pct(dimension.pass_rate)} · ${dimension.passed}/${dimension.cases}`),
      ]),
    ),
  );
}

function caseDetail(row) {
  const details = el('details', {}, [
    el('summary', {}, `Ver ${plural(row.failed_checks.length, 'check fallado', 'checks fallados')}`),
    el('ul', {}, row.failed_checks.map((check) =>
      el('li', {}, [
        el('strong', {}, check.name),
        `: ${check.detail}`,
        check.evidence ? el('code', { lang: 'en' }, check.evidence) : null,
        check.truncated ? el('span', { class: 'truncated' }, ' Texto recortado.') : null,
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
        el('td', {}, badge(row.passed ? 'Pasa' : 'Falla', row.passed ? 'ok' : 'bad')),
        el('td', { class: 'num col-latency' }, duration(row.latency_ms)),
        el('td', {}, row.failed_checks.length ? plural(row.failed_checks.length, 'fallo', 'fallos') : '—'),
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
    el('button', { type: 'button', class: 'filter-btn', 'data-dimension': 'all', 'aria-pressed': 'true' }, 'Todas'),
    ...evaluation.dimensions.map((dimension) =>
      el('button', { type: 'button', class: 'filter-btn', 'data-dimension': dimension.name, 'aria-pressed': 'false' }, dimension.name),
    ),
  ];
  const statusButton = el('button', { type: 'button', class: 'filter-btn', 'aria-pressed': 'false' }, 'Solo fallos');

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
    count.textContent = `${visible} de ${total} casos`;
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
  count.textContent = `${total} de ${total} casos`;
}

function decisionLabel(decision) {
  if (decision === 'block') return ['Bloquea el merge', 'bad'];
  if (decision === 'warn') return ['Aviso, no bloquea', 'warn'];
  return ['CI OK', 'ok'];
}

function gate(gateData) {
  const target = byId('gate-panel');
  const [label, kind] = decisionLabel(gateData.decision);
  const delta = `${gateData.delta_points > 0 ? '+' : ''}${decimalFormat.format(gateData.delta_points)} pp`;

  const side = (title, sideData) =>
    el('div', { class: 'gate-side' }, [
      el('h3', {}, title),
      el('p', { class: 'value' }, pct(sideData.pass_rate)),
      el('p', {}, `${sideData.name} · ${sideData.passed}/${sideData.total} casos`),
      el('p', {}, `IC ${fixed(sideData.ci[0])} – ${fixed(sideData.ci[1])}`),
    ]);

  target.replaceChildren(
    el('div', { class: 'gate-grid' }, [
      side('Baseline', gateData.baseline),
      el('div', { class: 'gate-verdict' }, [
        el('span', { class: 'delta' }, delta),
        badge(label, kind),
        el('p', {}, `p = ${pValue(gateData.z_test.p_value)}`),
      ]),
      side('Nuevo', gateData.new),
    ]),
    el('dl', { class: 'gate-stats' }, [
      el('div', {}, [el('dt', {}, 'Confianza'), el('dd', {}, pct(gateData.confidence_level * 100))]),
      el('div', {}, [el('dt', {}, 'p-valor'), el('dd', {}, pValue(gateData.z_test.p_value))]),
      el('div', {}, [el('dt', {}, 'z'), el('dd', {}, fixed(gateData.z_test.z_score))]),
      el('div', {}, [el('dt', {}, 'IC de la diferencia'), el('dd', {}, `${fixed(gateData.z_test.ci[0])} – ${fixed(gateData.z_test.ci[1])}`)]),
      el('div', {}, [el('dt', {}, 'Regresiones'), el('dd', {}, gateData.regressions)]),
      el('div', {}, [el('dt', {}, 'Mejoras'), el('dd', {}, gateData.improvements)]),
    ]),
    el('p', { class: 'explain' }, 'La decisión no sale del número de regresiones: sale del test z. Una regresión individual puede ser real y no alcanzar significancia con esta muestra; el gate la muestra, pero no bloquea por ella.'),
    el('table', { class: 'data-table decision-table' }, [
      el('caption', {}, 'Cómo decide el gate'),
      el('thead', {}, el('tr', {}, [
        el('th', { scope: 'col' }, 'Situación'),
        el('th', { scope: 'col' }, 'Código de salida'),
        el('th', { scope: 'col' }, 'Efecto'),
      ])),
      el('tbody', {}, [
        el('tr', {}, [el('td', {}, 'Sin regresiones'), el('td', {}, '0'), el('td', {}, 'CI OK')]),
        el('tr', {}, [el('td', {}, 'Regresiones no significativas'), el('td', {}, '0'), el('td', {}, 'CI OK con advertencia')]),
        el('tr', {}, [el('td', {}, 'Caída de pass_rate significativa'), el('td', {}, '1'), el('td', {}, 'Bloquea el merge')]),
      ]),
    ]),
    el('p', { class: 'links' }, link(gateData.source.url, 'Ver el reporte del gate')),
  );
}

function bridge(bridgeData) {
  const target = byId('bridge-panel');
  target.replaceChildren(
    el('dl', {}, [
      el('div', {}, [el('dt', {}, 'Adaptador'), el('dd', {}, el('code', {}, bridgeData.adapter))]),
      el('div', {}, [el('dt', {}, 'Contrato'), el('dd', {}, el('code', {}, bridgeData.contract))]),
    ]),
    el('p', { class: 'note' }, bridgeData.note),
    el('p', { class: 'links' }, link(bridgeData.source.url, 'Ver el adaptador')),
  );
}

function limits(limitsData) {
  byId('limits-list').replaceChildren(...limitsData.map((limit) => el('li', {}, limit)));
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
        el('td', {}, link(source.url, 'Abrir')),
      ]),
    ),
  );
}

function render(data) {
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
  for (const section of document.querySelectorAll('[data-requires-data]')) section.hidden = true;
  byId('snapshot').hidden = true;
  const box = byId('data-error');
  box.replaceChildren(
    el('strong', {}, 'No se pudo cargar la evidencia.'),
    el('p', {}, `El navegador no pudo leer resultados/data.json (${error.message}). La página no muestra cifras parciales.`),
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

init();
