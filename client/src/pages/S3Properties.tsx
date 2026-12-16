import { useState } from 'react';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { ApiError, call, isNotImplemented, useAsync } from '../api';
import { Details } from '../components/Display';
import FormModal from '../components/FormModal';
import { useNotify } from '../context';
import { versioningInput } from '../s3Objects';

function Versioning({ bucket }: { bucket: string }) {
  const notify = useNotify();
  const [editing, setEditing] = useState(false);
  const { data, loading, error, reload } = useAsync(() => call('s3', 'GetBucketVersioning', { Bucket: bucket }), [bucket]);
  const next = data?.Status === 'Enabled' ? 'Suspended' : 'Enabled';
  return (
    <Container header={<Header variant="h2" actions={
      <SpaceBetween direction="horizontal" size="xs">
        <Button iconName="refresh" ariaLabel="Refresh bucket versioning" loading={loading} onClick={reload} />
        <Button disabled={!data || loading} onClick={() => setEditing(true)}>Edit</Button>
      </SpaceBetween>
    }>Bucket versioning</Header>}>
      {error ? <Unavailable error={error} /> : <Details data={data && { Status: data.Status ?? 'Disabled', MFADelete: data.MFADelete }} />}
      {editing && <FormModal
        title="Edit bucket versioning"
        submitLabel={next === 'Enabled' ? 'Enable versioning' : 'Suspend versioning'}
        fields={[{
          key: 'status', label: 'Bucket versioning', initial: next, disabled: true,
          description: next === 'Enabled'
            ? 'S3 will keep separate versions of new writes. Once enabled, versioning can be suspended but not disabled.'
            : 'Existing versions will remain. New writes can replace the null version of an object.',
        }]}
        onDismiss={() => setEditing(false)}
        onSubmit={async ({ status }) => {
          try {
            await call('s3', 'PutBucketVersioning', versioningInput(bucket, status));
          } catch (e) {
            if (isNotImplemented(e)) notify.error(e);
            throw e;
          }
          notify.success(`Updated versioning for ${bucket}`);
          reload();
        }}
      />}
    </Container>
  );
}

function Unavailable({ error }: { error: unknown }) {
  return isNotImplemented(error)
    ? <StatusIndicator type="warning">Not supported by aws-emulator</StatusIndicator>
    : <StatusIndicator type="error">{error instanceof Error ? error.message : 'Could not load settings'}</StatusIndicator>;
}

function Property({ bucket, title, operation }: { bucket: string; title: string; operation: string }) {
  const { data, error, loading, reload } = useAsync(async () => {
    try {
      const result = await call('s3', operation, { Bucket: bucket });
      if (operation === 'GetBucketLocation') return {
        BucketName: bucket, AWSRegion: result.LocationConstraint || 'us-east-1', BucketARN: `arn:aws:s3:::${bucket}`,
      };
      return result;
    } catch (e) {
      if (e instanceof ApiError && e.name === 'NoSuchTagSet') return { Tags: 'No tags' };
      if (e instanceof ApiError && e.name === 'ServerSideEncryptionConfigurationNotFoundError') return { Encryption: 'Not configured' };
      throw e;
    }
  }, [bucket, operation]);
  return (
    <Container header={<Header variant="h2" actions={
      <Button iconName="refresh" ariaLabel={`Refresh ${title}`} loading={loading} onClick={reload} />
    }>{title}</Header>}>
      {error ? <Unavailable error={error} /> : <Details data={data} />}
    </Container>
  );
}

export function S3Properties({ bucket }: { bucket: string }) {
  return (
    <SpaceBetween size="l">
      <Property bucket={bucket} title="Bucket overview" operation="GetBucketLocation" />
      <Versioning bucket={bucket} />
      <Property bucket={bucket} title="Tags" operation="GetBucketTagging" />
      <Property bucket={bucket} title="Default encryption" operation="GetBucketEncryption" />
    </SpaceBetween>
  );
}
