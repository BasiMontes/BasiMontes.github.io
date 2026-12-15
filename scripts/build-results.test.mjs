import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { after, test } from 'node:test';
import os from 'node:os';
import path from 'node:path';

import { buildResults, checkResults, renderResults } from './build-results.mjs';

const TEMP_DIRS = [];

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function writeText(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, value, 'utf8');
}

function git(dir, args) {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
}

function initRepo(dir, name) {
  mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-q']);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test']);
  git(dir, ['remote', 'add', 'origin', `https://github.com/example/${name}.git`]);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-q', '-m', 'fixture']);
}

function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'results-'));
  TEMP_DIRS.push(root);
  const bDir = path.join(root, 'b');
  const cDir = path.join(root, 'c');
  const runDir = path.join(bDir, 'evidence', 'run-a');

  writeJson(path.join(runDir, 'run.json'), {
    run_id: 'run-a',
    status: 'executed',
    stage: 'execute',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-03T00:00:00Z',
    calls: [
      { model: 'model-a', prompt_tokens: 10, completion_tokens: 5, cost_usd: 0, latency_ms: 100 },
      { model: 'model-a', prompt_tokens: 20, completion_tokens: 5, cost_usd: 0.001, latency_ms: 50 },
    ],
  });
  writeJson(path.join(runDir, 'analysis.json'), {
    requirement: {
      id: 'REQ-1',
      title: 'A requirement',
      summary: 'A summary',
      acceptance_criteria: [{ id: 'AC-1', text: 'First criterion' }],
    },
    scenarios: {
      scenarios: [{ id: 'SC-1', title: 'A scenario', type: 'happy_path', risk: 'high' }],
    },
  });
  writeJson(path.join(runDir, 'selection.json'), { selected: ['SC-1'] });
  writeJson(path.join(runDir, 'plan.json'), {
    cases: [{ id: 'TC-1', scenario_ref: 'SC-1', title: 'A case' }],
  });
  writeJson(path.join(runDir, 'diff.json'), {
    files: [{ path: 'tests/a.spec.ts', content: 'test' }],
  });
  writeJson(path.join(runDir, 'execution.json'), {
    passed: false,
    exit_code: 1,
    timed_out: false,
    duration_ms: 12,
  });
  writeJson(path.join(runDir, 'decisions.json'), [{ gate: 'scope', status: 'approved' }]);
  writeJson(path.join(runDir, 'failure_analysis.json'), {
    findings: [
      {
        test: 'tests/a.spec.ts',
        category: 'test_defect',
        summary: 'The test invents a premise',
        evidence: ['x'.repeat(500)],
        premises: [{ claim: 'Invented', source: 'spec', verified: false }],
      },
    ],
    open_questions: ['Is this real?'],
  });
  writeText(path.join(runDir, 'report.md'), '# Run\n');
  writeText(path.join(runDir, 'requirement.md'), '# Requirement\n');

  writeJson(path.join(cDir, 'evidence', 'eval.json'), {
    name: 'increment-1',
    dataset: 'datasets/x.jsonl',
    system_under_test: 'fake-adapter',
    total_cases: 2,
    passed: 1,
    failed: 1,
    pass_rate: 50,
    average_latency_ms: 1.5,
    finished_at: '2026-01-02T00:00:00Z',
    results: [
      {
        case_id: 'TC-2',
        dimension: 'safety',
        passed: false,
        latency_ms: 2,
        checks: [{ name: 'blocklist', passed: false, detail: 'found', evidence: 'text' }],
      },
      {
        case_id: 'TC-1',
        dimension: 'accuracy',
        passed: true,
        latency_ms: 1,
        checks: [{ name: 'exact', passed: true, detail: 'ok', evidence: 'text' }],
      },
    ],
  });
  writeJson(path.join(cDir, 'evidence', 'gate.json'), {
    confidence_level: 0.95,
    baseline_name: 'baseline',
    new_name: 'new',
    passed_baseline: 2,
    total_cases_baseline: 2,
    pass_rate_baseline: 100,
    passed_new: 1,
    total_cases_new: 2,
    pass_rate_new: 50,
    pass_rate_delta: -50,
    baseline_ci: { lower: 0.2, upper: 1 },
    new_ci: { lower: 0.1, upper: 0.9 },
    z_test: { z_score: -1.4, p_value: 0.16, is_significant: false, diff: -0.5, ci_lower: -0.9, ci_upper: 0.1 },
    total_regressions: 1,
    total_improvements: 0,
    finished_at: '2026-01-04T00:00:00Z',
  });
  writeText(path.join(cDir, 'src', 'adapter.py'), 'class Adapter: pass\n');

  initRepo(bDir, 'project-b');
  initRepo(cDir, 'project-c');

  const config = {
    project_b: {
      repo: '../b',
      runs: ['evidence/run-a'],
      case_study: {
        title: 'Case study',
        failed_run: 'run-a',
        passed_run: 'run-a',
        body: 'Body',
      },
    },
    project_c: {
      repo: '../c',
      evaluation: { path: 'evidence/eval.json', label: 'Deterministic', simulated: true },
      gate: { path: 'evidence/gate.json' },
      bridge: { path: 'src/adapter.py', adapter: 'Adapter', contract: 'run', note: 'Note' },
    },
    limits: ['A limit'],
  };

  return { root, bDir, cDir, config };
}

function build(ctx) {
  return buildResults({ config: ctx.config, projectBDir: ctx.bDir, projectCDir: ctx.cDir });
}

after(() => {
  for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

test('normaliza runs, evaluación y gate', () => {
  const ctx = fixture();
  const data = build(ctx);

  assert.equal(data.schema_version, 1);
  assert.equal(data.generated_at, '2026-01-04T00:00:00.000Z');
  assert.equal(data.project_b.runs.length, 1);

  const run = data.project_b.runs[0];
  assert.equal(run.tokens, 40);
  assert.equal(run.calls, 2);
  assert.deepEqual(run.models, ['model-a']);
  assert.equal(run.specs[0], 'tests/a.spec.ts');
  assert.equal(run.execution.passed, false);
  assert.equal(run.diagnosis.findings[0].category, 'test_defect');
  assert.equal(run.diagnosis.findings[0].evidence[0].text.length, 400);
  assert.equal(run.diagnosis.findings[0].evidence[0].truncated, true);
  assert.match(run.source.url, /^https:\/\/github\.com\/example\/project-b\/tree\/[0-9a-f]{40}\/evidence\/run-a$/);

  const evaluation = data.project_c.evaluations[0];
  assert.equal(evaluation.simulated, true);
  assert.equal(evaluation.cases.length, 2);
  assert.deepEqual(
    evaluation.cases.map((item) => item.case_id),
    ['TC-1', 'TC-2'],
  );
  assert.deepEqual(
    evaluation.dimensions.map((item) => item.name),
    ['accuracy', 'safety'],
  );
  assert.equal(evaluation.dimensions[1].pass_rate, 0);

  assert.equal(data.project_c.gate.decision, 'warn');
  assert.equal(data.project_c.gate.z_test.is_significant, false);
  assert.equal(data.project_c.gate.source.path, 'evidence/gate.json');
});

test('es determinista', () => {
  const ctx = fixture();
  assert.equal(renderResults(build(ctx)), renderResults(build(ctx)));
});

test('falla si falta un artefacto obligatorio', () => {
  const ctx = fixture();
  unlinkSync(path.join(ctx.bDir, 'evidence', 'run-a', 'analysis.json'));

  assert.throws(() => build(ctx), /analysis\.json/);
});

test('falla si los totales no cuadran', () => {
  const ctx = fixture();
  const file = path.join(ctx.cDir, 'evidence', 'eval.json');
  const report = JSON.parse(readFileSync(file, 'utf8'));
  report.passed = 2;
  writeJson(file, report);

  assert.throws(() => build(ctx), /passed \+ failed/);
});

test('falla si un booleano no es booleano', () => {
  const ctx = fixture();
  const file = path.join(ctx.cDir, 'evidence', 'gate.json');
  const report = JSON.parse(readFileSync(file, 'utf8'));
  report.z_test.is_significant = 'false';
  writeJson(file, report);

  assert.throws(() => build(ctx), /z_test\.is_significant: booleano esperado/);
});

test('checkResults detecta datos desactualizados', () => {
  const ctx = fixture();
  const output = path.join(ctx.root, 'data.json');
  writeFileSync(output, renderResults(build(ctx)), 'utf8');

  assert.equal(
    checkResults({ config: ctx.config, projectBDir: ctx.bDir, projectCDir: ctx.cDir, outputPath: output }).ok,
    true,
  );

  writeFileSync(output, '{"schema_version":0}\n', 'utf8');
  assert.equal(
    checkResults({ config: ctx.config, projectBDir: ctx.bDir, projectCDir: ctx.cDir, outputPath: output }).ok,
    false,
  );
});
