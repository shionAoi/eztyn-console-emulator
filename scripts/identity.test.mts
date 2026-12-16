import test from 'node:test';
import assert from 'node:assert/strict';
import { createIdentity, policyDocument } from '../client/src/identity.ts';

test('IAM create inputs use the correct name and policy fields', () => {
  assert.deepEqual(createIdentity('user', 'local', ''), ['CreateUser', { UserName: 'local' }]);
  const document = '{"Version":"2012-10-17","Statement":[]}';
  assert.deepEqual(createIdentity('role', 'local', document), ['CreateRole', { RoleName: 'local', AssumeRolePolicyDocument: document }]);
  assert.deepEqual(createIdentity('policy', 'local', document), ['CreatePolicy', { PolicyName: 'local', PolicyDocument: document }]);
  assert.throws(() => createIdentity('policy', 'local', 'null'), /object/);
});

test('policy display accepts URL-encoded or plain documents and never decodes twice', () => {
  const value = { Action: '100%25' };
  assert.deepEqual(policyDocument(JSON.stringify(value)), value);
  assert.deepEqual(policyDocument(encodeURIComponent(JSON.stringify(value))), value);
  assert.equal(policyDocument('invalid%'), 'invalid%');
});
