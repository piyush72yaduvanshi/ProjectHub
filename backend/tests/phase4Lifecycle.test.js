import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFECYCLE_STAGES, validateStageGate } from '../src/module/tenant/projects/lifecycle.service.js';

test('LIFECYCLE_STAGES contains all 10 stages in strict order', () => {
  assert.deepEqual(LIFECYCLE_STAGES, [
    'INTAKE',
    'QUOTATION',
    'STUDY',
    'DOCUMENTATION',
    'DESIGN',
    'VERIFICATION',
    'PUBLISHED',
    'EXECUTION',
    'QA',
    'DELIVERED',
  ]);
});

test('validateStageGate rejects skipping mandatory stages', async () => {
  await assert.rejects(
    () =>
      validateStageGate(
        { id: 'p1', companyId: 'c1', stage: 'INTAKE', description: 'Scope' },
        'DOCUMENTATION'
      ),
    (err) => err.code === 'STAGE_SKIP_NOT_ALLOWED' && err.statusCode === 400
  );
});

test('validateStageGate rejects same-stage transition with 409', async () => {
  await assert.rejects(
    () =>
      validateStageGate(
        { id: 'p1', companyId: 'c1', stage: 'INTAKE', description: 'Scope' },
        'INTAKE'
      ),
    (err) => err.code === 'STAGE_CONFLICT' && err.statusCode === 409
  );
});

test('validateStageGate allows backward revision from QA to EXECUTION', async () => {
  const res = await validateStageGate(
    { id: 'p1', companyId: 'c1', stage: 'QA' },
    'EXECUTION'
  );
  assert.equal(res.direction, 'BACKWARD');
});

test('validateStageGate rejects invalid backward jump from DELIVERED to INTAKE', async () => {
  await assert.rejects(
    () =>
      validateStageGate(
        { id: 'p1', companyId: 'c1', stage: 'DELIVERED' },
        'INTAKE'
      ),
    (err) => err.code === 'INVALID_STAGE_TRANSITION' && err.statusCode === 400
  );
});
