import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_PATH = path.join(ROOT, 'site', 'resultados', 'data.json');
const raw = readFileSync(DATA_PATH, 'utf8');
const data = JSON.parse(raw);

function sources() {
  return [
    ...data.project_b.runs.map((run) => run.source),
    ...data.project_c.evaluations.map((evaluation) => evaluation.source),
    data.project_c.gate.source,
    data.project_c.bridge.source,
  ];
}

test('data.json cumple el contrato v1', () => {
  assert.equal(data.schema_version, 1);
  assert.match(data.generated_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(data.project_b.runs.length >= 2);
  assert.ok(data.project_c.evaluations.length >= 1);
  assert.equal(data.project_c.gate.decision, 'ok');
  assert.ok(data.limits.length >= 1);
});

test('cada run tiene procedencia verificable', () => {
  for (const run of data.project_b.runs) {
    assert.match(run.source.url, /^https:\/\/github\.com\//);
    assert.match(run.source.commit, /^[0-9a-f]{7}$/);
    assert.ok(run.source.path.startsWith('evidence/'));
    assert.ok(run.plan.length >= 1);
    assert.ok(run.scenarios.length >= 1);
  }
});

test('la evaluación cuadra con sus casos y dimensiones', () => {
  const evaluation = data.project_c.evaluations[0];
  assert.equal(evaluation.cases.length, evaluation.total_cases);
  assert.equal(evaluation.passed + evaluation.failed, evaluation.total_cases);
  assert.equal(
    evaluation.dimensions.reduce((total, dimension) => total + dimension.cases, 0),
    evaluation.total_cases,
  );
  assert.equal(
    evaluation.dimensions.reduce((total, dimension) => total + dimension.passed, 0),
    evaluation.passed,
  );
  for (const item of evaluation.cases) {
    assert.equal(item.passed, item.failed_checks.length === 0);
  }
});

test('el gate conserva confianza, intervalos y p-valor', () => {
  const gate = data.project_c.gate;
  assert.ok(gate.confidence_level > 0 && gate.confidence_level < 1);
  if (gate.decision === 'block') assert.equal(gate.z_test.is_significant, true);
  if (gate.decision === 'ok') assert.equal(gate.z_test.diff >= 0 || !gate.z_test.is_significant, true);
  assert.equal(gate.baseline.ci.length, 2);
  assert.equal(gate.new.ci.length, 2);
  assert.ok(gate.z_test.p_value >= 0 && gate.z_test.p_value <= 1);
});

test('no se publican rutas locales ni secretos', () => {
  assert.doesNotMatch(raw, /\/Users\/|\/private\/var\/|sk-[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}/);
});

test('el JSON se mantiene por debajo de 200 KB', () => {
  assert.ok(statSync(DATA_PATH).size < 200 * 1024);
});

test('todas las fuentes apuntan a un commit', () => {
  for (const source of sources()) {
    assert.match(source.url, /^https:\/\/github\.com\/.+\/(blob|tree)\/[0-9a-f]{40}\/.+$/);
    assert.match(source.commit, /^[0-9a-f]{7}$/);
  }
});
