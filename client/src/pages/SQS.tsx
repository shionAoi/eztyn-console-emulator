import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import ResourceTable from '../components/ResourceTable';
import FormModal from '../components/FormModal';
import { Details, Json } from '../components/Display';
import { call, lastSegment, useAsync } from '../api';
import { useConfirmDelete, useNotify, useSplitPanel } from '../context';
import {
  channelFields, channelInput, deleteMessageInput, fifoFields, listQueues, mergeMessages,
  messageInput, queueChanges, queueSettings,
} from '../messaging';

interface Queue { name: string; url: string }

export function SqsQueues() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [creating, setCreating] = useState(false);
  const { data, loading, reload } = useAsync(
    () => listQueues(input => call('sqs', 'ListQueues', input)).then(urls => urls.map(url => ({ url, name: lastSegment(url) }))),
    [],
  );

  return (
    <>
      <ResourceTable<Queue>
        title="Queues"
        items={data}
        loading={loading}
        trackBy="url"
        onReload={reload}
        columns={[
          { id: 'name', header: 'Name', sortingField: 'name', cell: (q) => <Link href={`/sqs/${q.name}`} onFollow={(e) => { e.preventDefault(); navigate(`/sqs/${q.name}`); }}>{q.name}</Link> },
          { id: 'type', header: 'Type', cell: (q) => (q.name.endsWith('.fifo') ? 'FIFO' : 'Standard') },
          { id: 'url', header: 'URL', cell: (q) => q.url },
        ]}
        actions={(sel) => (
          <>
            <Button disabled={!sel} onClick={async () => {
              if (sel && await confirmDelete({ type: 'queue', name: sel.name }) && await notify.run(() => call('sqs', 'DeleteQueue', { QueueUrl: sel.url }), `Successfully deleted queue ${sel.name}`)) reload();
            }}>Delete</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>Create queue</Button>
          </>
        )}
      />
      {creating && (
        <FormModal
          title="Create queue"
          fields={channelFields}
          onDismiss={() => setCreating(false)}
          onSubmit={async (v) => {
            const input = channelInput('sqs', v);
            await call('sqs', 'CreateQueue', input);
            notify.success(`Created ${input.QueueName}`);
            reload();
          }}
        />
      )}
    </>
  );
}

interface Message { MessageId: string; Body: string; ReceiptHandle: string; Attributes?: Record<string, string>; MessageAttributes?: unknown }

export function SqsQueue() {
  const name = useParams().name!;
  return <QueueDetail key={name} name={name} />;
}

function QueueDetail({ name }: { name: string }) {
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const fifo = name.endsWith('.fifo');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [polling, setPolling] = useState(false);
  const [selected, setSelected] = useState<Message>();

  const queue = useAsync(async () => {
    const { QueueUrl } = await call('sqs', 'GetQueueUrl', { QueueName: name });
    const { Attributes } = await call('sqs', 'GetQueueAttributes', { QueueUrl, AttributeNames: ['All'] });
    return { url: QueueUrl as string, attributes: Attributes as Record<string, string> };
  }, [name]);
  const url = queue.data?.url;
  const attributes = queue.data?.attributes;
  const contentBased = attributes?.ContentBasedDeduplication !== 'false';
  const busy = polling || removing;

  useSplitPanel(selected ? { header: `Message ${selected.MessageId}`, content: <Json value={selected} /> } : null, [selected]);

  const poll = async () => {
    setPolling(true);
    try {
      const r = await call('sqs', 'ReceiveMessage', { QueueUrl: url, MaxNumberOfMessages: 10, WaitTimeSeconds: 2, AttributeNames: ['All'], MessageAttributeNames: ['All'] });
      const got: Message[] = r.Messages ?? [];
      setMessages(m => mergeMessages(m, got));
      setSelected(current => got.some(message => message.MessageId === current?.MessageId) ? undefined : current);
      notify.success(`Received ${got.length} message(s)`);
    } catch (e) {
      notify.error(e);
    } finally {
      setPolling(false);
    }
  };

  const remove = async (message?: Message) => {
    if (!url || busy) return;
    const confirmed = message
      ? await confirmDelete({ type: 'message', name: message.MessageId, warning: `This removes the selected message from ${name}.` })
      : await confirmDelete({ type: 'queue', name, verb: 'Purge', warning: 'All messages in the queue will be permanently deleted.' });
    if (!confirmed) return;
    setRemoving(true);
    const ok = message
      ? await notify.run(() => call('sqs', 'DeleteMessage', deleteMessageInput(url, message)), 'Message deleted')
      : await notify.run(() => call('sqs', 'PurgeQueue', { QueueUrl: url }), 'Queue purged');
    if (ok) {
      setMessages(rows => message ? rows.filter(row => row !== message) : []);
      setSelected(undefined);
      queue.reload();
    }
    setRemoving(false);
  };

  return (
    <ContentLayout header={
      <Header variant="h1" actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button disabled={!url || busy} onClick={() => remove()}>Purge</Button>
          <Button variant="primary" disabled={!url} onClick={() => setSending(true)}>Send message</Button>
        </SpaceBetween>
      }>{name}</Header>
    }>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2" actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel="Refresh" loading={queue.loading} onClick={queue.reload} />
            <Button disabled={!attributes || queue.loading || busy} onClick={() => setEditing(true)}>Edit</Button>
          </SpaceBetween>
        }>Details</Header>}>
          <Details data={queue.data && { URL: queue.data.url, ...queue.data.attributes }} columns={4} />
        </Container>
        <ResourceTable<Message>
          variant="container"
          title="Received messages"
          description="A received message can return when the visibility timeout ends. Delete it after processing to prevent redelivery."
          items={messages}
          loading={false}
          trackBy="MessageId"
          onSelect={setSelected}
          columns={[
            { id: 'id', header: 'Message ID', cell: (m) => m.MessageId },
            { id: 'body', header: 'Body', cell: (m) => m.Body.slice(0, 120) },
            { id: 'sent', header: 'Sent', cell: (m) => (m.Attributes?.SentTimestamp ? new Date(Number(m.Attributes.SentTimestamp)).toISOString() : '-') },
            { id: 'count', header: 'Receive count', cell: (m) => m.Attributes?.ApproximateReceiveCount ?? '-' },
          ]}
          actions={(sel) => (
            <>
              <Button disabled={!sel?.ReceiptHandle || !url || busy} onClick={() => sel && remove(sel)}>Delete</Button>
              <Button variant="primary" loading={polling} disabled={!url || removing} onClick={poll}>Poll for messages</Button>
            </>
          )}
        />
      </SpaceBetween>
      {editing && url && attributes && (
        <FormModal
          title="Edit queue attributes"
          submitLabel="Save changes"
          fields={queueSettings.map(({ key, label, min, max }) => ({
            key, label, initial: attributes[key], optional: attributes[key] === undefined,
            description: `${min} to ${max} seconds.` + (key === 'MessageRetentionPeriod' ? ' Reducing retention can permanently delete older messages.' : ''),
          }))}
          onDismiss={() => setEditing(false)}
          onSubmit={async values => {
            const changes = queueChanges(attributes, values);
            if (Number(changes.MessageRetentionPeriod) < Number(attributes.MessageRetentionPeriod)) {
              const confirmed = await confirmDelete({ type: 'message retention for queue', name, verb: 'Reduce',
                warning: `Messages older than ${changes.MessageRetentionPeriod} seconds may be permanently deleted.` });
              if (!confirmed) throw new Error('Retention change cancelled. No settings were saved.');
            }
            await call('sqs', 'SetQueueAttributes', { QueueUrl: url, Attributes: changes });
            notify.success('Queue attributes updated');
            queue.reload();
          }}
        />
      )}
      {sending && url && (
        <FormModal
          title="Send message"
          submitLabel="Send"
          fields={[
            { key: 'body', label: 'Message body', multiline: true },
            ...(fifo ? fifoFields(contentBased) : [{ key: 'delay', label: 'Delay seconds', initial: '0' }]),
          ]}
          onDismiss={() => setSending(false)}
          onSubmit={async (v) => {
            await call('sqs', 'SendMessage', messageInput('sqs', url, v, contentBased, fifo));
            notify.success('Message sent');
            queue.reload();
          }}
        />
      )}
    </ContentLayout>
  );
}
