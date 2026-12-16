import { CATALOG, getPath, itemsOf, ResourceDef, ServiceDef } from './catalog';
import { collectPages } from './pagination';

export const toggleFavorite = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id];

export interface InventoryRow { name: string; id: string; service: string; type: string; href: string }
interface Source {
  service: ServiceDef;
  sdk: string;
  operation: string;
  resource: ResourceDef;
  href: (id: string) => string;
}

function sourcesFor(service: ServiceDef): Source[] {
  const sources: Source[] = service.resources.map(resource => ({
    service, sdk: service.sdk, operation: resource.list, resource,
    href: id => '/' + service.id + '/' + resource.id + (resource.noDetail || !id ? '' : '/' + encodeURIComponent(id)),
  }));
  function add(name: string, list: string, items: string, key: string, href: Source['href'], sdk = service.sdk, input?: Record<string, unknown>) {
    sources.unshift({ service, sdk, operation: list, href, resource: { id: list, name, list, items, key, columns: [key], input } });
  }
  const detail = (path: string) => (id: string) => path + '/' + encodeURIComponent(id);
  switch (service.id) {
    case 's3': add('Buckets', 'ListBuckets', 'Buckets', 'Name', detail('/s3')); break;
    case 'lambda': add('Functions', 'ListFunctions', 'Functions', 'FunctionName', detail('/lambda/functions')); break;
    case 'dynamodb': add('Tables', 'ListTables', 'TableNames', 'TableName', detail('/dynamodb/tables')); break;
    case 'sqs': add('Queues', 'ListQueues', 'QueueUrls', 'QueueUrl', url => detail('/sqs')(url.split('/').pop()!), service.sdk, { MaxResults: 1000 }); break;
    case 'sns': add('Topics', 'ListTopics', 'Topics', 'TopicArn', detail('/sns/topics')); break;
    case 'iam':
      add('Users', 'ListUsers', 'Users', 'UserName', () => '/iam?tab=users');
      add('Policies', 'ListPolicies', 'Policies', 'PolicyName', () => '/iam?tab=policies', service.sdk, { Scope: 'Local' });
      add('Roles', 'ListRoles', 'Roles', 'RoleName', () => '/iam?tab=roles');
      break;
    case 'secretsmanager': add('Secrets', 'ListSecrets', 'SecretList', 'Name', () => '/secrets'); break;
    case 'systems-manager': add('Parameters', 'DescribeParameters', 'Parameters', 'Name', () => '/ssm'); break;
    case 'cloudwatch': add('Log groups', 'DescribeLogGroups', 'logGroups', 'logGroupName', detail('/logs'), 'cloudwatch-logs'); break;
  }
  return sources;
}
export const inventorySources = CATALOG.flatMap(sourcesFor);
export const primarySource = (s: ServiceDef) => inventorySources.find(src => src.service === s && (!s.count || src.operation === s.count[0]))!;

type ListCall = (service: string, operation: string, input: object) => Promise<Record<string, unknown>>;
export function loadSource(source: Source, call: ListCall, cancelled?: () => boolean) {
  const { sdk, service, operation, resource } = source;
  return collectPages(input => call(sdk, operation, input), resource.input ?? {}, page =>
    itemsOf(resource, page).map((item): InventoryRow => {
      const id = resource.key ? String(getPath(item, resource.key) ?? '') : '';
      const name = String(getPath(item, resource.columns[0]) ?? id);
      return { name, id, href: source.href(id), service: service.name, type: resource.name };
    }), cancelled);
}
