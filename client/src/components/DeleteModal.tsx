import { useState } from 'react';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

export interface DeleteRequest {
  /** Resource type, lower case: "bucket", "queue". */
  type: string;
  name: string;
  /** Action verb; defaults to "Delete". */
  verb?: string;
  warning?: string;
}

const CONFIRM = 'confirm';

/** Ask for explicit confirmation before removing a resource. */
export default function DeleteModal({ type, name, verb = 'Delete', warning, onConfirm, onDismiss }: DeleteRequest & { onConfirm(): void; onDismiss(): void }) {
  const [text, setText] = useState('');
  const ok = text === CONFIRM;
  return (
    <Modal
      visible
      onDismiss={onDismiss}
      header={`${verb} ${type}`}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" disabled={!ok} onClick={onConfirm} data-testid="confirm-delete">{verb}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); if (ok) onConfirm(); }}>
        <SpaceBetween size="m">
          <Box variant="span">
            {verb} {type} <Box variant="span" fontWeight="bold">{name}</Box> permanently? You can&apos;t undo this action.
          </Box>
          <Alert type="warning" statusIconAriaLabel="Warning">
            {warning ?? `Proceeding with this action will ${verb.toLowerCase()} the ${type} and all of its content.`}
          </Alert>
          <FormField label={<>To avoid accidental deletions, we ask you to provide additional written consent.</>} description={`To confirm this action, type "${CONFIRM}".`}>
            <Input value={text} onChange={({ detail }) => setText(detail.value)} placeholder={CONFIRM} autoFocus ariaRequired />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
