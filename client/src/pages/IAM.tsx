import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import ResourceTable from '../components/ResourceTable';
import { Details, formatDate, Json } from '../components/Display';
import { call, useAsync } from '../api';
import { useConfirmDelete, useNotify, useSplitPanel } from '../context';

import Button from '@cloudscape-design/components/button';
import FormModal from '../components/FormModal';
import { createIdentity, IdentityKind, policyDocument as doc } from '../identity';
import { collectPages } from '../pagination';

function list<T>(operation: string, field: string, input = {}) {
  return collectPages(page => call('iam', operation, page), input, result => (result[field] ?? []) as T[]);
}

interface Role { RoleName: string; Arn: string; CreateDate?: string; AssumeRolePolicyDocument?: string; Description?: string }
interface User { UserName: string; Arn: string; CreateDate?: string }
interface Policy { PolicyName: string; Arn: string; DefaultVersionId: string; AttachmentCount?: number; UpdateDate?: string }

function RoleDetails({ role }: { role: Role }) {
  const { data } = useAsync(async () => ({
    attached: (await call('iam', 'ListAttachedRolePolicies', { RoleName: role.RoleName })).AttachedPolicies ?? [],
    inline: (await call('iam', 'ListRolePolicies', { RoleName: role.RoleName })).PolicyNames ?? [],
  }), [role.RoleName]);
  return (
    <SpaceBetween size="m">
      <Details data={{ Arn: role.Arn, Description: role.Description, 'Attached policies': data?.attached.map((p: { PolicyName: string }) => p.PolicyName).join(', ') || '-', 'Inline policies': data?.inline.join(', ') || '-' }} />
      <Box variant="h4">Trust policy</Box>
      <Json value={doc(role.AssumeRolePolicyDocument)} />
    </SpaceBetween>
  );
}

function UserDetails({ user }: { user: User }) {
  const { data } = useAsync(async () => ({
    keys: (await call('iam', 'ListAccessKeys', { UserName: user.UserName })).AccessKeyMetadata ?? [],
    attached: (await call('iam', 'ListAttachedUserPolicies', { UserName: user.UserName })).AttachedPolicies ?? [],
  }), [user.UserName]);
  return (
    <SpaceBetween size="m">
      <Details data={{ Arn: user.Arn, 'Attached policies': data?.attached.map((p: { PolicyName: string }) => p.PolicyName).join(', ') || '-' }} columns={2} />
      <Box variant="h4">Access keys</Box>
      <Json value={data?.keys} />
    </SpaceBetween>
  );
}

function PolicyDetails({ policy }: { policy: Policy }) {
  const { data } = useAsync(
    () => call('iam', 'GetPolicyVersion', { PolicyArn: policy.Arn, VersionId: policy.DefaultVersionId }).then((r) => doc(r.PolicyVersion?.Document)),
    [policy.Arn],
  );
  return <Json value={data} />;
}

type Selection = { kind: 'role'; item: Role } | { kind: 'user'; item: User } | { kind: 'policy'; item: Policy } | undefined;

export default function Iam() {
  const [sel, setSel] = useState<Selection>();
  const [params, setParams] = useSearchParams();
  const identity = useAsync(() => call('sts', 'GetCallerIdentity'), []);
  const roles = useAsync(() => list<Role>('ListRoles', 'Roles'), []);
  const users = useAsync(() => list<User>('ListUsers', 'Users'), []);
  const policies = useAsync(() => list<Policy>('ListPolicies', 'Policies', { Scope: 'Local' }), []);

  const [creating, setCreating] = useState<IdentityKind>();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  function refresh(kind: IdentityKind) {
    setSel(undefined);
    ({ user: users, role: roles, policy: policies })[kind].reload();
  }
  function actions(kind: IdentityKind, id?: string) {
    async function remove() {
      if (!id || !await confirmDelete({ type: kind, name: id })) return;
      const [operation, field] = { user: ['DeleteUser', 'UserName'], role: ['DeleteRole', 'RoleName'], policy: ['DeletePolicy', 'PolicyArn'] }[kind];
      if (await notify.run(() => call('iam', operation, { [field]: id }), 'Deleted ' + kind + ' ' + id)) refresh(kind);
    }
    return <SpaceBetween direction="horizontal" size="xs">
      <Button disabled={!id} onClick={remove}>Delete</Button>
      <Button variant="primary" onClick={() => setCreating(kind)}>Create {kind}</Button>
    </SpaceBetween>;
  }

  useSplitPanel(
    sel?.kind === 'role' ? { header: sel.item.RoleName, content: <RoleDetails role={sel.item} /> }
      : sel?.kind === 'user' ? { header: sel.item.UserName, content: <UserDetails user={sel.item} /> }
      : sel?.kind === 'policy' ? { header: sel.item.PolicyName, content: <PolicyDetails policy={sel.item} /> }
      : null,
    [sel],
  );

  return (
    <ContentLayout header={<Header variant="h1">IAM</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Caller identity (STS)</Header>}>
          <Details data={identity.data} keys={['Account', 'UserId', 'Arn']} />
        </Container>
        {creating && <FormModal title={'Create ' + creating} onDismiss={() => setCreating(undefined)}
          fields={[
            { key: 'name', label: 'Name' },
            ...(creating === 'user' ? [] : [{ key: 'document', label: creating === 'role' ? 'Trust policy' : 'Policy document',
              json: true, initial: JSON.stringify({ Version: '2012-10-17', Statement: [] }, null, 2) }]),
          ]}
          onSubmit={async values => {
            const [operation, input] = createIdentity(creating, values.name, values.document);
            await call('iam', operation, input);
            notify.success('Created ' + creating + ' ' + values.name);
            refresh(creating);
          }}
        />}
        <Tabs
          activeTabId={params.get('tab') ?? 'users'}
          onChange={({ detail }) => { setSel(undefined); setParams({ tab: detail.activeTabId }); }}
          tabs={[
            {
              id: 'users', label: 'Users',
              content: <ResourceTable<User> variant="container" title="Users" items={users.data} loading={users.loading} trackBy="Arn" onReload={users.reload}
                actions={item => actions('user', item?.UserName)}
                onSelect={(item) => setSel(item && { kind: 'user', item })}
                columns={[
                  { id: 'name', header: 'User name', sortingField: 'UserName', cell: (u) => u.UserName },
                  { id: 'arn', header: 'ARN', cell: (u) => u.Arn },
                  { id: 'created', header: 'Created', sortingField: 'CreateDate', cell: (u) => (u.CreateDate ? formatDate(u.CreateDate) : '-') },
                ]} />,
            },
            {
              id: 'roles', label: 'Roles',
              content: <ResourceTable<Role> variant="container" title="Roles" items={roles.data} loading={roles.loading} trackBy="Arn" onReload={roles.reload}
                actions={item => actions('role', item?.RoleName)}
                onSelect={(item) => setSel(item && { kind: 'role', item })}
                columns={[
                  { id: 'name', header: 'Role name', sortingField: 'RoleName', cell: (r) => r.RoleName },
                  { id: 'arn', header: 'ARN', cell: (r) => r.Arn },
                  { id: 'created', header: 'Created', sortingField: 'CreateDate', cell: (r) => (r.CreateDate ? formatDate(r.CreateDate) : '-') },
                ]} />,
            },
            {
              id: 'policies', label: 'Policies',
              content: <ResourceTable<Policy> variant="container" title="Customer managed policies" items={policies.data} loading={policies.loading} trackBy="Arn" onReload={policies.reload}
                actions={item => actions('policy', item?.Arn)}
                onSelect={(item) => setSel(item && { kind: 'policy', item })}
                columns={[
                  { id: 'name', header: 'Policy name', sortingField: 'PolicyName', cell: (p) => p.PolicyName },
                  { id: 'arn', header: 'ARN', cell: (p) => p.Arn },
                  { id: 'attached', header: 'Attachments', cell: (p) => p.AttachmentCount ?? 0 },
                  { id: 'updated', header: 'Updated', cell: (p) => (p.UpdateDate ? formatDate(p.UpdateDate) : '-') },
                ]} />,
            },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
