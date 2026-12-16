import { useState } from 'react';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import FormModal from '../components/FormModal';
import { call, fetchFields, isNotImplemented, useAsync } from '../api';
import { useNotify } from '../context';
import { renderLimited } from '../components/Limited';
import { optionLimits } from '../limits';
import { configurationInput, deployInput, environmentInput, FunctionConfig, publishInput } from '../lambdaFunctions';

interface Dialog {
  onDismiss(): void;
  onSuccess(): void;
}

const runtimeLimits = optionLimits('lambda', 'CreateFunction', 'Runtime');

// Undefined while loading or unavailable; forms then keep a text input.
const useRuntimes = (enabled: boolean) => useAsync(async () =>
  enabled ? (await fetchFields('lambda', 'CreateFunction')).find(f => f.name === 'Runtime')?.options : undefined, [enabled]).data;

export function DeployModal({ current, onDismiss, onSuccess }: Dialog & { current?: FunctionConfig }) {
  const notify = useNotify();
  const runtimes = useRuntimes(!current);
  const [values, setValues] = useState<Record<string, string>>({ Runtime: 'nodejs22.x', Handler: 'index.handler' });
  const [source, setSource] = useState('zip');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const input = await deployInput(values, source === 'zip'
        ? { type: 'zip', file: files[0] }
        : { type: 's3', bucket: values.bucket, key: values.key, version: values.version }, current);
      await call('lambda', current ? 'UpdateFunctionCode' : 'CreateFunction', input);
      notify.success(current ? `Submitted code update for ${current.FunctionName}` : `Created function ${values.FunctionName}`);
      onSuccess();
      onDismiss();
    } catch (e) {
      if (isNotImplemented(e)) notify.error(e);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = (key: string, label: string, description?: string) => (
    <FormField label={label} description={description}>
      <Input value={values[key] ?? ''} disabled={busy} onChange={({ detail }) => setValues(v => ({ ...v, [key]: detail.value }))} />
    </FormField>
  );

  return (
    <Modal visible onDismiss={() => !busy && onDismiss()} header={current ? `Update code for ${current.FunctionName}` : 'Create function'}
      footer={<Box float="right"><SpaceBetween direction="horizontal" size="xs">
        <Button variant="link" onClick={onDismiss} disabled={busy}>Cancel</Button>
        <Button variant="primary" loading={busy} onClick={submit}>{current ? 'Deploy' : 'Create function'}</Button>
      </SpaceBetween></Box>}>
      <SpaceBetween size="m">
        {current
          ? <Alert type="warning">This replaces the code in $LATEST. Published versions will not change.</Alert>
          : <>
            {field('FunctionName', 'Function name')}
            {runtimes
              ? <FormField label="Runtime" errorText={runtimeLimits[values.Runtime]}>
                <Select filteringType="auto" renderOption={renderLimited(value => runtimeLimits[value])} selectedOption={{ value: values.Runtime }} disabled={busy}
                  options={runtimes.map(value => ({ value }))}
                  onChange={({ detail }) => setValues(v => ({ ...v, Runtime: detail.selectedOption.value! }))} />
              </FormField>
              : field('Runtime', 'Runtime', 'Enter a runtime identifier supported by your emulator.')}
            {field('Handler', 'Handler', 'The entry point in your deployment package.')}
            {field('Role', 'Execution role ARN', 'Use an existing IAM role in your local emulator.')}
          </>}
        <FormField label="Code source">
          <SegmentedControl label="Code source" selectedId={source}
            options={[{ id: 'zip', text: 'Upload .zip file' }, { id: 's3', text: 'S3' }]}
            onChange={({ detail }) => setSource(detail.selectedId)} />
        </FormField>
        {source === 'zip'
          ? <FormField label="Deployment package" constraintText="For packages larger than 50 MB, use S3.">
            <FileUpload value={files} accept=".zip" showFileSize onChange={({ detail }) => setFiles(detail.value)}
              i18nStrings={{ uploadButtonText: () => 'Choose file', dropzoneText: () => 'Drop a .zip file here', removeFileAriaLabel: (_, name) => `Remove ${name}` }} />
          </FormField>
          : <>
            {field('bucket', 'S3 bucket', 'The bucket must be in the same Region as your function.')}
            {field('key', 'Object key', 'Include the prefix and file name.')}
            {field('version', 'Object version ID (optional)')}
          </>}
        {error && <Alert type="error">{error}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

export type EditMode = 'config' | 'environment' | 'publish' | 'code';

export function FunctionEditor({ current, mode, onDismiss, onSuccess }: Dialog & { current: FunctionConfig; mode: EditMode }) {
  const notify = useNotify();
  const runtimes = useRuntimes(mode === 'config' && current.PackageType !== 'Image');
  const save = async (operation: string, input: object) => {
    try {
      const result = await call('lambda', operation, input);
      notify.success(operation === 'PublishVersion' ? `Published version ${result.Version}` : `Update submitted for ${current.FunctionName}`);
      onSuccess();
    } catch (e) {
      if (isNotImplemented(e)) notify.error(e);
      throw e;
    }
  };

  if (mode === 'code') {
    if (current.PackageType !== 'Image') return <DeployModal current={current} onDismiss={onDismiss} onSuccess={onSuccess} />;
    return <FormModal title="Deploy new image" submitLabel="Deploy" onDismiss={onDismiss}
      fields={[{ key: 'ImageUri', label: 'Container image URI', description: 'This replaces the image in $LATEST.' }]}
      onSubmit={({ ImageUri }) => save('UpdateFunctionCode', { FunctionName: current.FunctionName, RevisionId: current.RevisionId, ImageUri })} />;
  }
  if (mode === 'publish') return <FormModal title="Publish new version" submitLabel="Publish" onDismiss={onDismiss}
    fields={[{ key: 'description', label: 'Version description', optional: true, description: 'Publish an immutable snapshot of $LATEST.' }]}
    onSubmit={v => save('PublishVersion', publishInput(current, v.description))} />;

  if (mode === 'environment') return <FormModal title="Edit environment variables" submitLabel="Save" onDismiss={onDismiss}
    fields={[{ key: 'variables', label: 'Environment variables', json: true, initial: JSON.stringify(current.Environment?.Variables ?? {}, null, 2),
      description: 'Replace the complete set of variables with a JSON object of string values. Use {} to remove all variables.' }]}
    onSubmit={v => save('UpdateFunctionConfiguration', environmentInput(current, v.variables))} />;

  return <FormModal title="Edit general configuration" submitLabel="Save" onDismiss={onDismiss}
    fields={[
      { key: 'Description', label: 'Description', initial: current.Description, optional: true },
      { key: 'MemorySize', label: 'Memory (MB)', initial: String(current.MemorySize ?? '') },
      { key: 'Timeout', label: 'Timeout (seconds)', initial: String(current.Timeout ?? '') },
      { key: 'Role', label: 'Execution role ARN', initial: current.Role },
      ...(current.PackageType === 'Image' ? [] : [
        { key: 'Runtime', label: 'Runtime', initial: current.Runtime, options: runtimes, limits: runtimeLimits },
        { key: 'Handler', label: 'Handler', initial: current.Handler },
      ]),
    ]}
    onSubmit={v => save('UpdateFunctionConfiguration', configurationInput(current, v))} />;
}
