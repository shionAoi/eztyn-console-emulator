export type IdentityKind = 'user' | 'role' | 'policy';

export function createIdentity(kind: IdentityKind, name: string, document = ''): [string, Record<string, string>] {
  if (kind === 'user') return ['CreateUser', { UserName: name }];
  const parsed = JSON.parse(document);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Enter a policy JSON object.');
  return kind === 'role' ? ['CreateRole', { RoleName: name, AssumeRolePolicyDocument: document }]
    : ['CreatePolicy', { PolicyName: name, PolicyDocument: document }];
}

export function policyDocument(document?: string) {
  if (!document) return undefined;
  try { return JSON.parse(document); } catch {
    try { return JSON.parse(decodeURIComponent(document)); } catch { return document; }
  }
}
