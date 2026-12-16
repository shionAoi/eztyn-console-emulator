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
import { Details } from '../components/Display';
import { call, lastSegment, useAsync } from '../api';
import { useConfirmDelete, useNotify } from '../context';
import {
  channelFields, channelInput, fifoFields, listSubscriptions, listTopics, messageInput,
  subscribeInput, unsubscribeInput, type Subscription,
} from '../messaging';

interface Topic { arn: string; name: string }

export function SnsTopics() {
  const navigate = useNavigate();
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [creating, setCreating] = useState(false);
  const { data, loading, reload } = useAsync(
    () => listTopics(input => call('sns', 'ListTopics', input)).then(topics => topics.map(t => ({ arn: t.TopicArn, name: lastSegment(t.TopicArn, ':') }))),
    [],
  );

  return (
    <>
      <ResourceTable<Topic>
        title="Topics"
        items={data}
        loading={loading}
        trackBy="arn"
        onReload={reload}
        columns={[
          { id: 'name', header: 'Name', sortingField: 'name', cell: (t) => <Link href={`/sns/topics/${encodeURIComponent(t.arn)}`} onFollow={(e) => { e.preventDefault(); navigate(`/sns/topics/${encodeURIComponent(t.arn)}`); }}>{t.name}</Link> },
          { id: 'type', header: 'Type', cell: t => t.name.endsWith('.fifo') ? 'FIFO' : 'Standard' },
          { id: 'arn', header: 'ARN', cell: (t) => t.arn },
        ]}
        actions={(sel) => (
          <>
            <Button disabled={!sel} onClick={async () => {
              if (sel && await confirmDelete({ type: 'topic', name: sel.name, warning: 'Deleting a topic also deletes all of its subscriptions.' }) && await notify.run(() => call('sns', 'DeleteTopic', { TopicArn: sel.arn }), `Successfully deleted topic ${sel.name}`)) reload();
            }}>Delete</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>Create topic</Button>
          </>
        )}
      />
      {creating && (
        <FormModal
          title="Create topic"
          fields={channelFields}
          onDismiss={() => setCreating(false)}
          onSubmit={async (v) => {
            const input = channelInput('sns', v);
            await call('sns', 'CreateTopic', input);
            notify.success(`Created ${input.Name}`);
            reload();
          }}
        />
      )}
    </>
  );
}

export function SnsTopic() {
  // The route param is the full topic ARN (URL-encoded).
  const arn = useParams().name!;
  return <TopicDetail key={arn} arn={arn} />;
}

function TopicDetail({ arn }: { arn: string }) {
  const notify = useNotify();
  const confirmDelete = useConfirmDelete();
  const [publishing, setPublishing] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const attrs = useAsync(() => call('sns', 'GetTopicAttributes', { TopicArn: arn }).then((r) => r.Attributes), [arn]);
  const subs = useAsync(() => listSubscriptions(arn, input => call('sns', 'ListSubscriptionsByTopic', input)), [arn]);
  const fifo = arn.endsWith('.fifo');
  const refresh = () => { attrs.reload(); subs.reload(); };
  const unsubscribe = async (sub: Subscription) => {
    if (!await confirmDelete({ type: 'subscription', name: sub.SubscriptionArn,
      warning: `The topic will stop sending messages to ${sub.Endpoint}.` })) return;
    setDeleting(true);
    if (await notify.run(() => call('sns', 'Unsubscribe', unsubscribeInput(arn, sub.SubscriptionArn)), 'Subscription deleted')) refresh();
    setDeleting(false);
  };

  return (
    <ContentLayout header={<Header variant="h1" actions={<Button variant="primary" onClick={() => setPublishing(true)}>Publish message</Button>}>{lastSegment(arn, ':')}</Header>}>
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <Details data={attrs.data} keys={['TopicArn', 'DisplayName', 'Owner', 'SubscriptionsConfirmed', 'SubscriptionsPending', 'FifoTopic', 'ContentBasedDeduplication', 'Policy']} />
        </Container>
        <ResourceTable<Subscription>
          variant="container"
          title="Subscriptions"
          items={subs.data}
          loading={subs.loading}
          trackBy={sub => JSON.stringify([sub.SubscriptionArn, sub.Protocol, sub.Endpoint])}
          onReload={refresh}
          actions={selected => <>
            <Button loading={deleting} disabled={!selected?.SubscriptionArn?.startsWith(arn + ':') || subs.loading}
              onClick={() => selected && unsubscribe(selected)}>Delete</Button>
            <Button disabled={deleting} onClick={() => setSubscribing(true)}>Create subscription</Button>
          </>}
          columns={[
            { id: 'protocol', header: 'Protocol', sortingField: 'Protocol', cell: (s) => s.Protocol },
            { id: 'endpoint', header: 'Endpoint', cell: (s) => s.Endpoint },
            { id: 'arn', header: 'Subscription ARN', cell: (s) => s.SubscriptionArn },
          ]}
        />
      </SpaceBetween>
      {subscribing && (
        <FormModal
          title="Create subscription"
          fields={[
            { key: 'protocol', label: 'Protocol', options: fifo ? ['sqs'] : ['sqs', 'lambda'] },
            { key: 'endpoint', label: 'Endpoint ARN', description: `Use a local ${fifo ? 'SQS queue' : 'SQS queue or Lambda function'}. For SQS delivery, the queue policy must allow sns.amazonaws.com to perform sqs:SendMessage from ${arn}. Creating a subscription does not change permissions.` },
            { key: 'raw', label: 'Raw message delivery', options: ['Disabled', 'Enabled'], description: 'For SQS only. Deliver the message body without the SNS envelope.' },
            { key: 'filter', label: 'Subscription filter policy (JSON)', json: true, optional: true, description: 'Match message attributes. Leave empty to receive every message.' },
          ]}
          onDismiss={() => setSubscribing(false)}
          onSubmit={async values => {
            const response = await call('sns', 'Subscribe', subscribeInput(arn, values));
            notify.success(response.SubscriptionArn?.startsWith('arn:') ? 'Subscription created' : 'Subscription requested. Check the confirmation status.');
            refresh();
          }}
        />
      )}
      {publishing && (
        <FormModal
          title="Publish message"
          submitLabel="Publish"
          fields={[
            { key: 'subject', label: 'Subject', optional: true },
            { key: 'message', label: 'Message body', multiline: true },
            ...(fifo ? fifoFields(attrs.data?.ContentBasedDeduplication !== 'false') : []),
          ]}
          onDismiss={() => setPublishing(false)}
          onSubmit={async (v) => {
            const r = await call('sns', 'Publish', messageInput('sns', arn, v, attrs.data?.ContentBasedDeduplication !== 'false'));
            notify.success(`Published message ${r.MessageId}`);
          }}
        />
      )}
    </ContentLayout>
  );
}
