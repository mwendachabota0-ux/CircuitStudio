import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getWorkbenchValidationReport } from './circuit-validation.ts';

test('workbench checks stay quiet until the user explicitly requests one', () => {
  let validationCalls = 0;
  const engine = {
    validate() {
      validationCalls += 1;
      return { errors: ['The sample has an open endpoint.'], warnings: [] };
    },
  };
  const spec = { title: 'Example', elements: [] };

  assert.deepEqual(getWorkbenchValidationReport(engine, spec, false), {
    errors: [],
    warnings: [],
  });
  assert.equal(validationCalls, 0);

  assert.deepEqual(getWorkbenchValidationReport(engine, spec, true), {
    errors: ['The sample has an open endpoint.'],
    warnings: [],
  });
  assert.equal(validationCalls, 1);
});
