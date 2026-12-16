import { isNotImplemented } from '../api';
import { useNotify } from '../context';
import { useState } from 'react';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { renderLimited } from './Limited';

export interface Field {
  key: string;
  label: string;
  initial?: string;
  description?: string;
  optional?: boolean;
  /** Validates as JSON and shows a monospace editor. */
  json?: boolean;
  multiline?: boolean;
  options?: string[];
  /** Reasons by option value, for options aws-emulator cannot run. */
  limits?: Record<string, string>;
  disabled?: boolean;
}

interface Props {
  title: string;
  fields: Field[];
  submitLabel?: string;
  onDismiss(): void;
  /** Throw to keep the modal open and show the error. */
  onSubmit(values: Record<string, string>): Promise<unknown>;
}

/** Generic create/edit dialog. Render it conditionally so its state resets each time it opens. */
export default function FormModal({ title, fields, submitLabel = 'Create', onDismiss, onSubmit }: Props) {
  const notify = useNotify();
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.initial ?? f.options?.[0] ?? ''])));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setValues((s) => ({ ...s, [k]: v }));

  const submit = async () => {
    for (const f of fields) {
      if (!f.optional && !values[f.key].trim()) return setError(`${f.label} is required`);
      if (f.json && values[f.key].trim()) {
        try { JSON.parse(values[f.key]); } catch (e) { return setError(`${f.label}: ${(e as Error).message}`); }
      }
    }
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(values);
      onDismiss();
    } catch (e) {
      if (isNotImplemented(e)) {
        notify.error(e);
        onDismiss();
        return;
      }
      setError(`${(e as Error).name}: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header={title}
      size={fields.some((f) => f.json || f.multiline) ? 'large' : 'medium'}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={busy} onClick={submit}>{submitLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Form>
          <SpaceBetween size="m">
            {fields.map((f) => (
              <FormField key={f.key} label={f.label} description={f.description} errorText={f.limits?.[values[f.key]]} constraintText={f.optional ? 'Optional' : undefined}>
                {f.options ? (
                  <Select
                    filteringType={f.options.length > 10 ? 'auto' : 'none'}
                    renderOption={renderLimited((value) => f.limits?.[value])}
                    selectedOption={{ value: values[f.key] }}
                    options={f.options.map((o) => ({ value: o }))}
                    onChange={({ detail }) => set(f.key, detail.selectedOption.value ?? '')}
                    disabled={f.disabled}
                  />
                ) : f.json || f.multiline ? (
                  <div className={f.json ? 'mono' : undefined}>
                    <Textarea
                      value={values[f.key]}
                      onChange={({ detail }) => set(f.key, detail.value)}
                      rows={f.json ? 14 : 6}
                      spellcheck={false}
                      disabled={f.disabled}
                    />
                  </div>
                ) : (
                  <Input value={values[f.key]} onChange={({ detail }) => set(f.key, detail.value)} disabled={f.disabled} />
                )}
              </FormField>
            ))}
            {error && <Alert type="error">{error}</Alert>}
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
