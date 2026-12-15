#!/usr/bin/env node
/**
 * Genera site/resultados/data.json a partir de la evidencia publicada en los
 * repos de los proyectos B y C.
 *
 * Uso:
 *   node scripts/build-results.mjs
 *   node scripts/build-results.mjs --check
 *
 * Variables opcionales:
 *   PROJECT_B_DIR  ruta al repo Agentic-QA-System
 *   PROJECT_C_DIR  ruta al repo AI-Testing-Evaluation
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(ROOT, 'scripts', 'results.config.json');
const OUTPUT_PATH = path.join(ROOT, 'site', 'resultados', 'data.json');
const MAX_TEXT = 400;
const SCHEMA_VERSION = 1;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function text(value, label) {
  assert(typeof value === 'string' && value.trim() !== '', `${label}: string no vacío esperado`);
  return value;
}

function number(value, label) {
  assert(typeof value === 'number' && Number.isFinite(value), `${label}: número esperado`);
  return value;
}

function array(value, label) {
  assert(Array.isArray(value), `${label}: array esperado`);
  return value;
}

function object(value, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value), `${label}: objeto esperado`);
  return value;
}

function boolean(value, label) {
  assert(typeof value === 'boolean', `${label}: booleano esperado`);
  return value;
}

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function truncate(value, label) {
  const source = text(String(value ?? ''), label);
  return {
    value: source.length > MAX_TEXT ? source.slice(0, MAX_TEXT) : source,
    truncated: source.length > MAX_TEXT,
  };
}

function normalizeRemote(remote) {
  const cleaned = remote.trim().replace(/\.git$/, '');
  const https = cleaned
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/^ssh:\/\/git@github\.com\//, 'https://github.com/');
  assert(/^https:\/\//.test(https), `remoto no soportado: ${remote}`);
  return https.replace(/\/$/, '');
}

function git(repoDir, args, label) {
  try {
    return execFileSync('git', args, { cwd: repoDir, encoding: 'utf8' }).trim();
  } catch (error) {
    throw new Error(`${label}: git ${args.join(' ')} falló en ${repoDir}: ${error.message}`);
  }
}

function sourceFor(repoDir, repoName, relPath, isDirectory = false) {
  const commit = git(repoDir, ['log', '-1', '--format=%H', '--', relPath], `procedencia de ${relPath}`);
  assert(commit, `procedencia de ${relPath}: no hay commit que lo publique`);
  const dirty = git(repoDir, ['status', '--porcelain', '--', relPath], `estado de ${relPath}`) !== '';
  const remote = git(repoDir, ['remote', 'get-url', 'origin'], `remoto de ${repoName}`);
  const url = `${normalizeRemote(remote)}/${isDirectory ? 'tree' : 'blob'}/${commit}/${relPath}`;
  return { repo: repoName, commit: commit.slice(0, 7), path: relPath, url, dirty };
}

function readText(repoDir, relPath, label) {
  const abs = path.join(repoDir, relPath);
  assert(existsSync(abs), `${label}: no existe ${relPath} en ${repoDir}`);
  return readFileSync(abs, 'utf8');
}

function readJson(repoDir, relPath, label) {
  try {
    return JSON.parse(readText(repoDir, relPath, label));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(`${label}: JSON inválido en ${relPath}: ${error.message}`);
    throw error;
  }
}

function buildRun(repoDir, relPath) {
  const prefix = `${relPath}/`;
  const run = object(readJson(repoDir, `${prefix}run.json`, `${relPath} run`), 'run.json');
  const analysis = object(readJson(repoDir, `${prefix}analysis.json`, `${relPath} analysis`), 'analysis.json');
  const selection = object(readJson(repoDir, `${prefix}selection.json`, `${relPath} selection`), 'selection.json');
  const plan = object(readJson(repoDir, `${prefix}plan.json`, `${relPath} plan`), 'plan.json');
  const diff = object(readJson(repoDir, `${prefix}diff.json`, `${relPath} diff`), 'diff.json');
  const execution = object(readJson(repoDir, `${prefix}execution.json`, `${relPath} execution`), 'execution.json');
  const decisions = array(readJson(repoDir, `${prefix}decisions.json`, `${relPath} decisions`), 'decisions.json');
  readText(repoDir, `${prefix}report.md`, `${relPath} report`);

  const calls = array(run.calls, `${relPath} run.calls`).map((call, index) =>
    object(call, `${relPath} run.calls[${index}]`),
  );
  const models = [...new Set(calls.map((call) => text(call.model, `${relPath} model`)))].sort();
  const tokens = calls.reduce(
    (total, call) => total + number(call.prompt_tokens, `${relPath} prompt_tokens`) + number(call.completion_tokens, `${relPath} completion_tokens`),
    0,
  );
  const cost = calls.reduce((total, call) => total + number(call.cost_usd, `${relPath} cost_usd`), 0);
  const latency = calls.reduce((total, call) => total + number(call.latency_ms, `${relPath} latency_ms`), 0);

  const requirement = object(analysis.requirement, `${relPath} analysis.requirement`);
  const acceptance = array(requirement.acceptance_criteria, `${relPath} acceptance_criteria`).map((item) => {
    if (typeof item === 'string') return text(item, `${relPath} acceptance criterion`);
    const criterion = object(item, `${relPath} acceptance criterion`);
    return `${text(criterion.id, `${relPath} AC id`)}: ${text(criterion.text, `${relPath} AC text`)}`;
  });

  const scenarioBlock = object(analysis.scenarios, `${relPath} analysis.scenarios`);
  const scenarios = array(scenarioBlock.scenarios, `${relPath} scenarios`).map((item, index) => {
    const scenario = object(item, `${relPath} scenario[${index}]`);
    return {
      id: text(scenario.id, `${relPath} scenario id`),
      title: text(scenario.title, `${relPath} scenario title`),
      type: text(scenario.type, `${relPath} scenario type`),
      risk: text(scenario.risk, `${relPath} scenario risk`),
    };
  });

  const cases = array(plan.cases, `${relPath} plan.cases`).map((item, index) => {
    const testCase = object(item, `${relPath} plan case[${index}]`);
    return {
      id: text(testCase.id, `${relPath} case id`),
      scenario_ref: text(testCase.scenario_ref, `${relPath} case scenario_ref`),
      title: text(testCase.title, `${relPath} case title`),
    };
  });

  const specs = array(diff.files, `${relPath} diff.files`).map((item, index) =>
    text(object(item, `${relPath} diff file[${index}]`).path, `${relPath} spec path`),
  );

  const exitCode = number(execution.exit_code, `${relPath} exit_code`);
  const timedOut = boolean(execution.timed_out, `${relPath} timed_out`);
  const passed = boolean(execution.passed, `${relPath} passed`);

  const gates = decisions.map((item, index) => {
    const decision = object(item, `${relPath} decision[${index}]`);
    return {
      gate: text(decision.gate, `${relPath} gate`),
      status: text(decision.status, `${relPath} gate status`),
    };
  });

  let diagnosis = null;
  const failurePath = `${prefix}failure_analysis.json`;
  if (existsSync(path.join(repoDir, failurePath))) {
    const failure = object(readJson(repoDir, failurePath, `${relPath} failure_analysis`), 'failure_analysis');
    const findings = array(failure.findings, `${relPath} findings`).map((item, index) => {
      const finding = object(item, `${relPath} finding[${index}]`);
      const evidence = array(finding.evidence, `${relPath} finding evidence`).map((line, lineIndex) => {
        const truncated = truncate(line, `${relPath} finding evidence[${lineIndex}]`);
        return { text: truncated.value, truncated: truncated.truncated };
      });
      const premises = array(finding.premises ?? [], `${relPath} finding premises`).map((premise, premiseIndex) => {
        const value = object(premise, `${relPath} premise[${premiseIndex}]`);
        return {
          claim: text(value.claim, `${relPath} premise claim`),
          source: text(value.source, `${relPath} premise source`),
          verified: boolean(value.verified, `${relPath} premise verified`),
        };
      });
      return {
        test: text(finding.test, `${relPath} finding test`),
        category: text(finding.category, `${relPath} finding category`),
        summary: text(finding.summary, `${relPath} finding summary`),
        evidence,
        premises,
      };
    });
    const openQuestions = array(failure.open_questions ?? [], `${relPath} open questions`).map((question, index) =>
      text(question, `${relPath} open question[${index}]`),
    );
    diagnosis = { findings, open_questions: openQuestions };
  }

  return {
    id: text(run.run_id, `${relPath} run_id`),
    status: text(run.status, `${relPath} status`),
    stage: text(run.stage, `${relPath} stage`),
    created_at: text(run.created_at, `${relPath} created_at`),
    updated_at: text(run.updated_at, `${relPath} updated_at`),
    models,
    calls: calls.length,
    tokens,
    cost_usd: round(cost, 6),
    latency_ms: round(latency, 1),
    requirement: {
      id: text(requirement.id, `${relPath} requirement id`),
      title: text(requirement.title, `${relPath} requirement title`),
      summary: text(requirement.summary, `${relPath} requirement summary`),
      acceptance_criteria: acceptance,
    },
    scenarios,
    selected_scenarios: array(selection.selected, `${relPath} selection`).map((id, index) =>
      text(id, `${relPath} selected[${index}]`),
    ),
    plan: cases,
    specs,
    execution: {
      passed,
      exit_code: exitCode,
      timed_out: timedOut,
      duration_ms: round(number(execution.duration_ms, `${relPath} duration_ms`), 0),
    },
    gates,
    diagnosis,
    source: sourceFor(repoDir, 'Agentic-QA-System', relPath, true),
  };
}

function buildEvaluation(repoDir, entry) {
  const relPath = text(entry.path, 'project_c.evaluation.path');
  const report = object(readJson(repoDir, relPath, 'evaluación de C'), 'evaluation');
  const results = array(report.results, `${relPath} results`);
  const total = number(report.total_cases, `${relPath} total_cases`);
  const passed = number(report.passed, `${relPath} passed`);
  const failed = number(report.failed, `${relPath} failed`);
  assert(results.length === total, `${relPath}: results no coincide con total_cases`);
  assert(passed + failed === total, `${relPath}: passed + failed no coincide con total_cases`);
  assert(Math.abs(number(report.pass_rate, `${relPath} pass_rate`) - (passed / total) * 100) < 0.01, `${relPath}: pass_rate incoherente`);

  const cases = results
    .map((item, index) => {
      const result = object(item, `${relPath} result[${index}]`);
      const checks = array(result.checks, `${relPath} checks[${index}]`);
      const failedChecks = checks
        .filter((check) => !boolean(object(check, `${relPath} check`).passed, `${relPath} check passed`))
        .map((check) => {
          const detail = truncate(check.detail, `${relPath} check detail`);
          const evidence = truncate(check.evidence, `${relPath} check evidence`);
          return {
            name: text(check.name, `${relPath} check name`),
            detail: detail.value,
            evidence: evidence.value,
            truncated: detail.truncated || evidence.truncated,
          };
        });
      return {
        case_id: text(result.case_id, `${relPath} case_id`),
        dimension: text(result.dimension, `${relPath} dimension`),
        passed: boolean(result.passed, `${relPath} result passed`),
        latency_ms: round(number(result.latency_ms, `${relPath} latency_ms`), 1),
        failed_checks: failedChecks,
      };
    })
    .sort((a, b) => a.case_id.localeCompare(b.case_id));

  const dimensions = [...new Set(cases.map((item) => item.dimension))].sort().map((name) => {
    const group = cases.filter((item) => item.dimension === name);
    const groupPassed = group.filter((item) => item.passed).length;
    return {
      name,
      cases: group.length,
      passed: groupPassed,
      pass_rate: round((groupPassed / group.length) * 100, 2),
    };
  });

  return {
    name: text(report.name, `${relPath} name`),
    label: text(entry.label, 'project_c.evaluation.label'),
    simulated: boolean(entry.simulated, 'project_c.evaluation.simulated'),
    adapter: text(report.system_under_test, `${relPath} system_under_test`),
    dataset: text(report.dataset, `${relPath} dataset`),
    total_cases: total,
    passed,
    failed,
    pass_rate: round(number(report.pass_rate, `${relPath} pass_rate`), 2),
    average_latency_ms: round(number(report.average_latency_ms, `${relPath} average_latency_ms`), 1),
    dimensions,
    cases,
    source: sourceFor(repoDir, 'AI-Testing-Evaluation', relPath),
  };
}

function buildGate(repoDir, entry) {
  const relPath = text(entry.path, 'project_c.gate.path');
  const report = object(readJson(repoDir, relPath, 'gate de C'), 'gate');
  const zTest = object(report.z_test, `${relPath} z_test`);
  const zDiff = number(zTest.diff, `${relPath} z_test.diff`);
  const significant = boolean(zTest.is_significant, `${relPath} z_test.is_significant`);
  const regressions = number(report.total_regressions, `${relPath} total_regressions`);
  // Misma regla que `run_ci_check` en AI-Testing-Evaluation: solo bloquea una
  // caída negativa y significativa; el resto de regresiones es advertencia.
  const decision = zDiff < 0 && significant ? 'block' : regressions > 0 ? 'warn' : 'ok';

  const baselineCi = object(report.baseline_ci, `${relPath} baseline_ci`);
  const newCi = object(report.new_ci, `${relPath} new_ci`);

  return {
    confidence_level: number(report.confidence_level, `${relPath} confidence_level`),
    baseline: {
      name: text(report.baseline_name, `${relPath} baseline_name`),
      passed: number(report.passed_baseline, `${relPath} passed_baseline`),
      total: number(report.total_cases_baseline, `${relPath} total_cases_baseline`),
      pass_rate: round(number(report.pass_rate_baseline, `${relPath} pass_rate_baseline`), 2),
      ci: [round(number(baselineCi.lower, `${relPath} baseline_ci.lower`), 4), round(number(baselineCi.upper, `${relPath} baseline_ci.upper`), 4)],
    },
    new: {
      name: text(report.new_name, `${relPath} new_name`),
      passed: number(report.passed_new, `${relPath} passed_new`),
      total: number(report.total_cases_new, `${relPath} total_cases_new`),
      pass_rate: round(number(report.pass_rate_new, `${relPath} pass_rate_new`), 2),
      ci: [round(number(newCi.lower, `${relPath} new_ci.lower`), 4), round(number(newCi.upper, `${relPath} new_ci.upper`), 4)],
    },
    delta_points: round(number(report.pass_rate_delta, `${relPath} pass_rate_delta`), 2),
    z_test: {
      z_score: round(number(zTest.z_score, `${relPath} z_test.z_score`), 4),
      p_value: round(number(zTest.p_value, `${relPath} z_test.p_value`), 4),
      diff: round(zDiff, 4),
      ci: [
        round(number(zTest.ci_lower, `${relPath} z_test.ci_lower`), 4),
        round(number(zTest.ci_upper, `${relPath} z_test.ci_upper`), 4),
      ],
      is_significant: significant,
    },
    decision,
    regressions,
    improvements: number(report.total_improvements, `${relPath} total_improvements`),
    source: sourceFor(repoDir, 'AI-Testing-Evaluation', relPath),
  };
}

function latestTimestamp(values) {
  const times = values.map((value) => {
    const time = new Date(value).getTime();
    assert(Number.isFinite(time), `timestamp inválido: ${value}`);
    return time;
  });
  assert(times.length > 0, 'no hay timestamps de artefactos');
  return new Date(Math.max(...times)).toISOString();
}

export function buildResults({ config, projectBDir, projectCDir }) {
  object(config, 'config');
  assert(existsSync(projectBDir), `PROJECT_B_DIR no existe: ${projectBDir}`);
  assert(existsSync(projectCDir), `PROJECT_C_DIR no existe: ${projectCDir}`);

  const runs = array(config.project_b?.runs, 'project_b.runs').map((relPath) =>
    buildRun(projectBDir, text(relPath, 'project_b.runs[]')),
  );
  assert(runs.length > 0, 'project_b.runs está vacío');

  const caseStudyConfig = object(config.project_b?.case_study, 'project_b.case_study');
  for (const key of ['failed_run', 'passed_run']) {
    assert(runs.some((run) => run.id === caseStudyConfig[key]), `case_study.${key} no coincide con ningún run`);
  }

  const evaluationConfig = object(config.project_c?.evaluation, 'project_c.evaluation');
  const gateConfig = object(config.project_c?.gate, 'project_c.gate');
  const evaluation = buildEvaluation(projectCDir, evaluationConfig);
  const gate = buildGate(projectCDir, gateConfig);

  const bridgeConfig = object(config.project_c?.bridge, 'project_c.bridge');
  const bridgePath = text(bridgeConfig.path, 'project_c.bridge.path');
  readText(projectCDir, bridgePath, 'puente B→C');
  const bridge = {
    adapter: text(bridgeConfig.adapter, 'project_c.bridge.adapter'),
    contract: text(bridgeConfig.contract, 'project_c.bridge.contract'),
    note: text(bridgeConfig.note, 'project_c.bridge.note'),
    source: sourceFor(projectCDir, 'AI-Testing-Evaluation', bridgePath),
  };

  const evaluationReport = object(
    readJson(projectCDir, text(evaluationConfig.path, 'project_c.evaluation.path'), 'evaluación de C'),
    'evaluación de C',
  );
  const gateReport = object(
    readJson(projectCDir, text(gateConfig.path, 'project_c.gate.path'), 'gate de C'),
    'gate de C',
  );
  const generatedAt = latestTimestamp([
    ...runs.map((run) => run.updated_at),
    text(evaluationReport.finished_at, 'evaluation finished_at'),
    text(gateReport.finished_at, 'gate finished_at'),
  ]);

  return {
    schema_version: SCHEMA_VERSION,
    generated_at: generatedAt,
    project_b: {
      runs,
      case_study: {
        title: text(caseStudyConfig.title, 'case_study.title'),
        failed_run: text(caseStudyConfig.failed_run, 'case_study.failed_run'),
        passed_run: text(caseStudyConfig.passed_run, 'case_study.passed_run'),
        body: text(caseStudyConfig.body, 'case_study.body'),
      },
    },
    project_c: {
      evaluations: [evaluation],
      gate,
      bridge,
    },
    limits: array(config.limits, 'limits').map((limit, index) => text(limit, `limits[${index}]`)),
  };
}

export function renderResults(data) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function checkResults({ config, projectBDir, projectCDir, outputPath = OUTPUT_PATH }) {
  const expected = renderResults(buildResults({ config, projectBDir, projectCDir }));
  assert(existsSync(outputPath), `no existe ${path.relative(ROOT, outputPath)}; ejecuta npm run build:results`);
  const current = readFileSync(outputPath, 'utf8');
  return { ok: current === expected, current, expected };
}

function loadConfig() {
  return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
}

function resolveRepo(configured, envName) {
  return process.env[envName] ? path.resolve(process.env[envName]) : path.resolve(ROOT, configured);
}

function main() {
  const check = process.argv.includes('--check');
  const config = loadConfig();
  const projectBDir = resolveRepo(config.project_b.repo, 'PROJECT_B_DIR');
  const projectCDir = resolveRepo(config.project_c.repo, 'PROJECT_C_DIR');

  try {
    if (check) {
      const result = checkResults({ config, projectBDir, projectCDir });
      if (!result.ok) {
        console.error('data.json no coincide con la evidencia publicada. Ejecuta: npm run build:results');
        process.exit(1);
      }
      console.log('data.json está actualizado.');
      return;
    }

    const data = buildResults({ config, projectBDir, projectCDir });
    mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    writeFileSync(OUTPUT_PATH, renderResults(data), 'utf8');
    console.log(`Escrito ${path.relative(ROOT, OUTPUT_PATH)} (${data.project_b.runs.length} runs, ${data.project_c.evaluations.length} evaluación).`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
