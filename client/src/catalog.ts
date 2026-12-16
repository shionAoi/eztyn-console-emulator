// Data-driven definitions of every service the emulator implements (probed against aws-emulator 1.0.492).
// Pure data + helpers, no React: scripts/check-catalog.mts imports it to verify each list call.
import { collectPages } from './pagination';

export interface ResourceDef {
  /** URL slug, e.g. "clusters". */
  id: string;
  /** Display name, plural, e.g. "Clusters". */
  name: string;
  /** SDK list operation (without "Command"). */
  list: string;
  input?: Record<string, unknown>;
  /** Path to the items in the list output; `a[].b` flattens. A non-array value is shown as one item. */
  items: string;
  /** Path to the unique identifier inside an item. Bare-string items become `{ [key]: value }`. */
  key: string;
  /** Item field paths shown as columns; the first is the name column. */
  columns: string[];
  /** Batch-describe the listed ids for richer rows: [operation, input field, output path]. */
  expand?: [string, string, string];
  /** Describe one item: [operation, input field (suffix [] wraps the id in an array), output path, extra input]. */
  get?: [string, string, string?, Record<string, unknown>?];
  del?: [string, string, Record<string, unknown>?];
  /** Request template for the guided create form and its JSON view. */
  create?: [string, Record<string, unknown>];
  /** Items have no stable id: no detail page. */
  noDetail?: boolean;
  /** Extra operations in the Actions menu; set from RESOURCE_ACTIONS. */
  actions?: ResourceAction[];
}

/** [menu label, SDK operation, request template]; "{id}" in any string is replaced with the selected item's id. */
export type ResourceAction = [string, string, Record<string, unknown>];

export interface NavLink { text: string; href: string }

export interface ServiceDef {
  /** URL slug; also the first path segment of bespoke pages. */
  id: string;
  /** @aws-sdk/client-<sdk> */
  sdk: string;
  name: string;
  category: string;
  description: string;
  resources: ResourceDef[];
  /** Bespoke pages (and extra links) shown in the side navigation. */
  links?: NavLink[];
  /** Other first path segments that belong to this service's navigation. */
  aliases?: string[];
  /** Count shown on Console Home: [operation, items path]. Defaults to the first resource. */
  count?: [string, string, Record<string, unknown>?];
}

const r = (id: string, name: string, list: string, items: string, key: string, columns: string[], more: Partial<ResourceDef> = {}): ResourceDef =>
  ({ id, name, list, items, key, columns, ...more });

const named = (field: string, value = 'my-resource') => ({ [field]: value });

export const CATEGORIES = [
  'Compute', 'Containers', 'Storage', 'Database', 'Networking & Content Delivery', 'Application Integration',
  'Analytics', 'Security, Identity, & Compliance', 'Management & Governance', 'Developer Tools',
  'Front-end Web & Mobile', 'Machine Learning', 'Migration & Transfer', 'Internet of Things', 'Media Services',
  'Cloud Financial Management',
];

const rdsFilter = (engine: string) => ({ Filters: [{ Name: 'engine', Values: [engine] }] });

export const CATALOG: ServiceDef[] = [
  // Compute
  {
    id: 'ec2', sdk: 'ec2', name: 'EC2', category: 'Compute', description: 'Inspect virtual machines, disks, and launch settings.',
    resources: [
      r('instances', 'Instances', 'DescribeInstances', 'Reservations[].Instances', 'InstanceId', ['InstanceId', 'State.Name', 'InstanceType', 'Placement.AvailabilityZone', 'PrivateIpAddress', 'PublicIpAddress', 'LaunchTime'],
        { get: ['DescribeInstances', 'InstanceIds[]', 'Reservations.0.Instances.0'], del: ['TerminateInstances', 'InstanceIds[]'], create: ['RunInstances', { ImageId: 'ami-12345678', InstanceType: 't3.micro', MinCount: 1, MaxCount: 1 }] }),
      r('launch-templates', 'Launch Templates', 'DescribeLaunchTemplates', 'LaunchTemplates', 'LaunchTemplateId', ['LaunchTemplateName', 'LaunchTemplateId', 'LatestVersionNumber', 'CreateTime'], { del: ['DeleteLaunchTemplate', 'LaunchTemplateId'] }),
      r('amis', 'AMIs', 'DescribeImages', 'Images', 'ImageId', ['Name', 'ImageId', 'State', 'Architecture', 'CreationDate'], { input: { Owners: ['self'] }, del: ['DeregisterImage', 'ImageId'] }),
      r('volumes', 'Volumes', 'DescribeVolumes', 'Volumes', 'VolumeId', ['VolumeId', 'Size', 'VolumeType', 'State', 'AvailabilityZone', 'CreateTime'],
        { del: ['DeleteVolume', 'VolumeId'], create: ['CreateVolume', { AvailabilityZone: 'us-east-1a', Size: 8, VolumeType: 'gp3' }] }),
      r('snapshots', 'Snapshots', 'DescribeSnapshots', 'Snapshots', 'SnapshotId', ['SnapshotId', 'VolumeId', 'VolumeSize', 'State', 'StartTime'], { input: { OwnerIds: ['self'] }, del: ['DeleteSnapshot', 'SnapshotId'] }),
      r('security-groups', 'Security Groups', 'DescribeSecurityGroups', 'SecurityGroups', 'GroupId', ['GroupName', 'GroupId', 'VpcId', 'Description'],
        { del: ['DeleteSecurityGroup', 'GroupId'], create: ['CreateSecurityGroup', { GroupName: 'my-sg', Description: 'My security group' }] }),
      r('key-pairs', 'Key Pairs', 'DescribeKeyPairs', 'KeyPairs', 'KeyName', ['KeyName', 'KeyPairId', 'KeyType', 'CreateTime'], { del: ['DeleteKeyPair', 'KeyName'], create: ['CreateKeyPair', named('KeyName', 'my-key')] }),
      r('elastic-ips', 'Elastic IPs', 'DescribeAddresses', 'Addresses', 'AllocationId', ['PublicIp', 'AllocationId', 'InstanceId', 'Domain'], { del: ['ReleaseAddress', 'AllocationId'], create: ['AllocateAddress', { Domain: 'vpc' }] }),
    ],
  },
  {
    id: 'vpc', sdk: 'ec2', name: 'VPC', category: 'Networking & Content Delivery', description: 'Trace local network boundaries, routes, and subnets.',
    resources: [
      r('vpcs', 'Your VPCs', 'DescribeVpcs', 'Vpcs', 'VpcId', ['VpcId', 'State', 'CidrBlock', 'IsDefault', 'DhcpOptionsId'], { del: ['DeleteVpc', 'VpcId'], create: ['CreateVpc', { CidrBlock: '10.0.0.0/16' }] }),
      r('subnets', 'Subnets', 'DescribeSubnets', 'Subnets', 'SubnetId', ['SubnetId', 'State', 'VpcId', 'CidrBlock', 'AvailabilityZone', 'AvailableIpAddressCount'],
        { del: ['DeleteSubnet', 'SubnetId'], create: ['CreateSubnet', { VpcId: 'vpc-...', CidrBlock: '10.0.1.0/24' }] }),
      r('route-tables', 'Route Tables', 'DescribeRouteTables', 'RouteTables', 'RouteTableId', ['RouteTableId', 'VpcId', 'Associations.0.Main'], { del: ['DeleteRouteTable', 'RouteTableId'] }),
      r('internet-gateways', 'Internet Gateways', 'DescribeInternetGateways', 'InternetGateways', 'InternetGatewayId', ['InternetGatewayId', 'Attachments.0.State', 'Attachments.0.VpcId'],
        { del: ['DeleteInternetGateway', 'InternetGatewayId'], create: ['CreateInternetGateway', {}] }),
      r('nat-gateways', 'NAT Gateways', 'DescribeNatGateways', 'NatGateways', 'NatGatewayId', ['NatGatewayId', 'State', 'VpcId', 'SubnetId', 'CreateTime'], { del: ['DeleteNatGateway', 'NatGatewayId'] }),
      r('security-groups', 'Security Groups', 'DescribeSecurityGroups', 'SecurityGroups', 'GroupId', ['GroupName', 'GroupId', 'VpcId', 'Description'], { del: ['DeleteSecurityGroup', 'GroupId'] }),
      r('network-acls', 'Network ACLs', 'DescribeNetworkAcls', 'NetworkAcls', 'NetworkAclId', ['NetworkAclId', 'VpcId', 'IsDefault'], { del: ['DeleteNetworkAcl', 'NetworkAclId'] }),
      r('endpoints', 'Endpoints', 'DescribeVpcEndpoints', 'VpcEndpoints', 'VpcEndpointId', ['VpcEndpointId', 'ServiceName', 'VpcEndpointType', 'State', 'VpcId']),
    ],
  },
  {
    id: 'ec2-autoscaling', sdk: 'auto-scaling', name: 'EC2 Auto Scaling', category: 'Compute', description: 'Review instance groups and their capacity settings.',
    resources: [
      r('groups', 'Auto Scaling groups', 'DescribeAutoScalingGroups', 'AutoScalingGroups', 'AutoScalingGroupName', ['AutoScalingGroupName', 'DesiredCapacity', 'MinSize', 'MaxSize', 'CreatedTime'],
        { get: ['DescribeAutoScalingGroups', 'AutoScalingGroupNames[]', 'AutoScalingGroups.0'], del: ['DeleteAutoScalingGroup', 'AutoScalingGroupName', { ForceDelete: true }] }),
      r('launch-configurations', 'Launch configurations', 'DescribeLaunchConfigurations', 'LaunchConfigurations', 'LaunchConfigurationName', ['LaunchConfigurationName', 'ImageId', 'InstanceType', 'CreatedTime'],
        { del: ['DeleteLaunchConfiguration', 'LaunchConfigurationName'] }),
    ],
  },
  {
    id: 'application-autoscaling', sdk: 'application-auto-scaling', name: 'Application Auto Scaling', category: 'Management & Governance', description: 'Find registered scaling targets and policies.',
    resources: [
      r('ecs', 'ECS scalable targets', 'DescribeScalableTargets', 'ScalableTargets', 'ResourceId', ['ResourceId', 'ScalableDimension', 'MinCapacity', 'MaxCapacity'], { input: { ServiceNamespace: 'ecs' } }),
      r('dynamodb', 'DynamoDB scalable targets', 'DescribeScalableTargets', 'ScalableTargets', 'ResourceId', ['ResourceId', 'ScalableDimension', 'MinCapacity', 'MaxCapacity'], { input: { ServiceNamespace: 'dynamodb' } }),
    ],
  },
  {
    id: 'lambda', sdk: 'lambda', name: 'Lambda', category: 'Compute', description: 'Inspect function packages and try a JSON event.',
    resources: [
      r('layers', 'Layers', 'ListLayers', 'Layers', 'LayerName', ['LayerName', 'LatestMatchingVersion.Version', 'LatestMatchingVersion.CompatibleRuntimes', 'LatestMatchingVersion.CreatedDate']),
      r('event-source-mappings', 'Event source mappings', 'ListEventSourceMappings', 'EventSourceMappings', 'UUID', ['UUID', 'EventSourceArn', 'FunctionArn', 'State', 'BatchSize'],
        { get: ['GetEventSourceMapping', 'UUID'], del: ['DeleteEventSourceMapping', 'UUID'] }),
    ],
    links: [{ text: 'Functions', href: '/lambda' }],
    count: ['ListFunctions', 'Functions'],
  },
  {
    id: 'lightsail', sdk: 'lightsail', name: 'Lightsail', category: 'Compute', description: 'Check the instance inventory for a small application.',
    resources: [
      r('instances', 'Instances', 'GetInstances', 'instances', 'name', ['name', 'state.name', 'blueprintName', 'bundleId', 'publicIpAddress', 'createdAt'],
        { get: ['GetInstance', 'instanceName', 'instance'], del: ['DeleteInstance', 'instanceName'] }),
      r('databases', 'Databases', 'GetRelationalDatabases', 'relationalDatabases', 'name', ['name', 'state', 'engine', 'engineVersion', 'createdAt']),
    ],
  },
  {
    id: 'batch', sdk: 'batch', name: 'Batch', category: 'Compute', description: 'Review queues that accept batch jobs.',
    resources: [
      r('job-queues', 'Job queues', 'DescribeJobQueues', 'jobQueues', 'jobQueueArn', ['jobQueueName', 'state', 'status', 'priority'], { del: ['DeleteJobQueue', 'jobQueue'] }),
      r('compute-environments', 'Compute environments', 'DescribeComputeEnvironments', 'computeEnvironments', 'computeEnvironmentArn', ['computeEnvironmentName', 'type', 'state', 'status'],
        { del: ['DeleteComputeEnvironment', 'computeEnvironment'] }),
      r('job-definitions', 'Job definitions', 'DescribeJobDefinitions', 'jobDefinitions', 'jobDefinitionArn', ['jobDefinitionName', 'revision', 'type', 'status'], { del: ['DeregisterJobDefinition', 'jobDefinition'] }),
    ],
  },
  {
    id: 'elasticbeanstalk', sdk: 'elastic-beanstalk', name: 'Elastic Beanstalk', category: 'Compute', description: 'Find application versions and deployment environments.',
    resources: [
      r('applications', 'Applications', 'DescribeApplications', 'Applications', 'ApplicationName', ['ApplicationName', 'Description', 'DateCreated', 'DateUpdated'],
        { del: ['DeleteApplication', 'ApplicationName'], create: ['CreateApplication', named('ApplicationName', 'my-app')] }),
      r('environments', 'Environments', 'DescribeEnvironments', 'Environments', 'EnvironmentId', ['EnvironmentName', 'ApplicationName', 'Status', 'Health', 'DateCreated']),
    ],
  },
  {
    id: 'apprunner', sdk: 'apprunner', name: 'App Runner', category: 'Compute', description: 'Inspect services that run a web application from source or an image.',
    resources: [
      r('services', 'Services', 'ListServices', 'ServiceSummaryList', 'ServiceArn', ['ServiceName', 'Status', 'ServiceUrl', 'CreatedAt'],
        { get: ['DescribeService', 'ServiceArn', 'Service'], del: ['DeleteService', 'ServiceArn'] }),
    ],
  },

  // Containers
  {
    id: 'ecs', sdk: 'ecs', name: 'Elastic Container Service', category: 'Containers', description: 'Explore clusters, tasks, and service definitions.',
    resources: [
      r('clusters', 'Clusters', 'ListClusters', 'clusterArns', 'clusterArn', ['clusterName', 'status', 'activeServicesCount', 'runningTasksCount', 'registeredContainerInstancesCount'],
        { expand: ['DescribeClusters', 'clusters', 'clusters'], get: ['DescribeClusters', 'clusters[]', 'clusters.0'], del: ['DeleteCluster', 'cluster'], create: ['CreateCluster', named('clusterName', 'my-cluster')] }),
      r('task-definitions', 'Task definitions', 'ListTaskDefinitions', 'taskDefinitionArns', 'taskDefinitionArn', ['taskDefinitionArn'],
        { get: ['DescribeTaskDefinition', 'taskDefinition', 'taskDefinition'], del: ['DeregisterTaskDefinition', 'taskDefinition'] }),
    ],
  },
  {
    id: 'ecr', sdk: 'ecr', name: 'Elastic Container Registry', category: 'Containers', description: 'Find repositories for private container images.',
    resources: [
      r('repositories', 'Private repositories', 'DescribeRepositories', 'repositories', 'repositoryName', ['repositoryName', 'repositoryUri', 'createdAt', 'imageTagMutability', 'encryptionConfiguration.encryptionType'],
        { get: ['DescribeRepositories', 'repositoryNames[]', 'repositories.0'], del: ['DeleteRepository', 'repositoryName', { force: true }], create: ['CreateRepository', named('repositoryName', 'my-repo')] }),
    ],
  },
  {
    id: 'ecr-public', sdk: 'ecr-public', name: 'ECR Public', category: 'Containers', description: 'Check repositories intended for public images.',
    resources: [
      r('repositories', 'Public repositories', 'DescribeRepositories', 'repositories', 'repositoryName', ['repositoryName', 'repositoryUri', 'createdAt'], { del: ['DeleteRepository', 'repositoryName', { force: true }] }),
    ],
  },
  {
    id: 'eks', sdk: 'eks', name: 'Elastic Kubernetes Service', category: 'Containers', description: 'Inspect cluster settings for Kubernetes workloads.',
    resources: [
      r('clusters', 'Clusters', 'ListClusters', 'clusters', 'name', ['name'], { get: ['DescribeCluster', 'name', 'cluster'], del: ['DeleteCluster', 'name'] }),
    ],
  },

  // Storage
  {
    id: 's3', sdk: 's3', name: 'S3', category: 'Storage', description: 'Open a bucket to browse keys, metadata, and saved versions.',
    resources: [], links: [{ text: 'General purpose buckets', href: '/s3' }], count: ['ListBuckets', 'Buckets'],
  },
  {
    id: 'efs', sdk: 'efs', name: 'EFS', category: 'Storage', description: 'Review file systems shared across compute instances.',
    resources: [
      r('file-systems', 'File systems', 'DescribeFileSystems', 'FileSystems', 'FileSystemId', ['Name', 'FileSystemId', 'LifeCycleState', 'SizeInBytes.Value', 'PerformanceMode', 'CreationTime'],
        { get: ['DescribeFileSystems', 'FileSystemId', 'FileSystems.0'], del: ['DeleteFileSystem', 'FileSystemId'], create: ['CreateFileSystem', { CreationToken: 'my-fs' }] }),
      r('access-points', 'Access points', 'DescribeAccessPoints', 'AccessPoints', 'AccessPointId', ['Name', 'AccessPointId', 'FileSystemId', 'LifeCycleState'], { del: ['DeleteAccessPoint', 'AccessPointId'] }),
    ],
  },
  {
    id: 'fsx', sdk: 'fsx', name: 'FSx', category: 'Storage', description: 'Find file systems and their storage configurations.',
    resources: [
      r('file-systems', 'File systems', 'DescribeFileSystems', 'FileSystems', 'FileSystemId', ['FileSystemId', 'FileSystemType', 'Lifecycle', 'StorageCapacity', 'CreationTime'], { del: ['DeleteFileSystem', 'FileSystemId'] }),
      r('backups', 'Backups', 'DescribeBackups', 'Backups', 'BackupId', ['BackupId', 'Lifecycle', 'Type', 'CreationTime'], { del: ['DeleteBackup', 'BackupId'] }),
    ],
  },
  {
    id: 'backup', sdk: 'backup', name: 'Backup', category: 'Storage', description: 'Check vaults and backup schedules.',
    resources: [
      r('vaults', 'Backup vaults', 'ListBackupVaults', 'BackupVaultList', 'BackupVaultName', ['BackupVaultName', 'NumberOfRecoveryPoints', 'EncryptionKeyArn', 'CreationDate'],
        { get: ['DescribeBackupVault', 'BackupVaultName'], del: ['DeleteBackupVault', 'BackupVaultName'], create: ['CreateBackupVault', named('BackupVaultName', 'my-vault')] }),
      r('plans', 'Backup plans', 'ListBackupPlans', 'BackupPlansList', 'BackupPlanId', ['BackupPlanName', 'BackupPlanId', 'CreationDate', 'LastExecutionDate'],
        { get: ['GetBackupPlan', 'BackupPlanId'], del: ['DeleteBackupPlan', 'BackupPlanId'] }),
    ],
  },
  {
    id: 'storagegateway', sdk: 'storage-gateway', name: 'Storage Gateway', category: 'Storage', description: 'Inspect gateways between local and remote storage.',
    resources: [r('gateways', 'Gateways', 'ListGateways', 'Gateways', 'GatewayARN', ['GatewayName', 'GatewayType', 'GatewayOperationalState', 'GatewayARN'])],
  },

  // Database
  {
    id: 'dynamodb', sdk: 'dynamodb', name: 'DynamoDB', category: 'Database', description: 'Open a table to query indexes or edit individual items.',
    resources: [
      r('backups', 'Backups', 'ListBackups', 'BackupSummaries', 'BackupArn', ['BackupName', 'TableName', 'BackupStatus', 'BackupType', 'BackupCreationDateTime'],
        { get: ['DescribeBackup', 'BackupArn', 'BackupDescription'], del: ['DeleteBackup', 'BackupArn'] }),
      r('global-tables', 'Global tables', 'ListGlobalTables', 'GlobalTables', 'GlobalTableName', ['GlobalTableName', 'ReplicationGroup']),
    ],
    links: [{ text: 'Tables', href: '/dynamodb' }],
    count: ['ListTables', 'TableNames'],
  },
  {
    id: 'dynamodb-streams', sdk: 'dynamodb-streams', name: 'DynamoDB Streams', category: 'Database', description: 'Locate streams that record changes to table items.',
    resources: [r('streams', 'Streams', 'ListStreams', 'Streams', 'StreamArn', ['TableName', 'StreamLabel', 'StreamArn'], { get: ['DescribeStream', 'StreamArn', 'StreamDescription'] })],
  },
  {
    id: 'rds', sdk: 'rds', name: 'Aurora and RDS', category: 'Database', description: 'Review database instances and parameter groups.',
    resources: [
      r('instances', 'Databases', 'DescribeDBInstances', 'DBInstances', 'DBInstanceIdentifier', ['DBInstanceIdentifier', 'DBInstanceStatus', 'Engine', 'DBInstanceClass', 'Endpoint.Address', 'InstanceCreateTime'],
        {
          get: ['DescribeDBInstances', 'DBInstanceIdentifier', 'DBInstances.0'], del: ['DeleteDBInstance', 'DBInstanceIdentifier', { SkipFinalSnapshot: true }],
          create: ['CreateDBInstance', { DBInstanceIdentifier: 'my-db', Engine: 'postgres', DBInstanceClass: 'db.t3.micro', AllocatedStorage: 20, MasterUsername: 'postgres', MasterUserPassword: 'change-me-123' }],
        }),
      r('clusters', 'Clusters', 'DescribeDBClusters', 'DBClusters', 'DBClusterIdentifier', ['DBClusterIdentifier', 'Status', 'Engine', 'EngineVersion', 'Endpoint', 'ClusterCreateTime'],
        { del: ['DeleteDBCluster', 'DBClusterIdentifier', { SkipFinalSnapshot: true }] }),
      r('snapshots', 'Snapshots', 'DescribeDBSnapshots', 'DBSnapshots', 'DBSnapshotIdentifier', ['DBSnapshotIdentifier', 'DBInstanceIdentifier', 'Status', 'Engine', 'SnapshotCreateTime'],
        { del: ['DeleteDBSnapshot', 'DBSnapshotIdentifier'] }),
      r('subnet-groups', 'Subnet groups', 'DescribeDBSubnetGroups', 'DBSubnetGroups', 'DBSubnetGroupName', ['DBSubnetGroupName', 'DBSubnetGroupDescription', 'VpcId', 'SubnetGroupStatus'],
        { del: ['DeleteDBSubnetGroup', 'DBSubnetGroupName'] }),
      r('parameter-groups', 'Parameter groups', 'DescribeDBParameterGroups', 'DBParameterGroups', 'DBParameterGroupName', ['DBParameterGroupName', 'DBParameterGroupFamily', 'Description']),
    ],
  },
  {
    id: 'docdb', sdk: 'docdb', name: 'DocumentDB', category: 'Database', description: 'Inspect clusters for document collections.',
    resources: [r('clusters', 'Clusters', 'DescribeDBClusters', 'DBClusters', 'DBClusterIdentifier', ['DBClusterIdentifier', 'Status', 'Engine', 'EngineVersion', 'Endpoint'], { input: rdsFilter('docdb'), del: ['DeleteDBCluster', 'DBClusterIdentifier', { SkipFinalSnapshot: true }] })],
  },
  {
    id: 'neptune', sdk: 'neptune', name: 'Neptune', category: 'Database', description: 'Find clusters that store graph relationships.',
    resources: [r('clusters', 'Clusters', 'DescribeDBClusters', 'DBClusters', 'DBClusterIdentifier', ['DBClusterIdentifier', 'Status', 'Engine', 'EngineVersion', 'Endpoint'], { input: rdsFilter('neptune'), del: ['DeleteDBCluster', 'DBClusterIdentifier', { SkipFinalSnapshot: true }] })],
  },
  {
    id: 'elasticache', sdk: 'elasticache', name: 'ElastiCache', category: 'Database', description: 'Check cache nodes and replication groups.',
    resources: [
      r('serverless', 'Serverless caches', 'DescribeServerlessCaches', 'ServerlessCaches', 'ServerlessCacheName', ['ServerlessCacheName', 'Status', 'Engine', 'MajorEngineVersion', 'CreateTime'],
        { del: ['DeleteServerlessCache', 'ServerlessCacheName'] }),
      r('clusters', 'Cache clusters', 'DescribeCacheClusters', 'CacheClusters', 'CacheClusterId', ['CacheClusterId', 'CacheClusterStatus', 'Engine', 'CacheNodeType', 'NumCacheNodes'],
        { del: ['DeleteCacheCluster', 'CacheClusterId'] }),
      r('replication-groups', 'Replication groups', 'DescribeReplicationGroups', 'ReplicationGroups', 'ReplicationGroupId', ['ReplicationGroupId', 'Status', 'Description', 'CacheNodeType'],
        { del: ['DeleteReplicationGroup', 'ReplicationGroupId'] }),
    ],
  },
  {
    id: 'memorydb', sdk: 'memorydb', name: 'MemoryDB', category: 'Database', description: 'Review clusters that keep application data in memory.',
    resources: [r('clusters', 'Clusters', 'DescribeClusters', 'Clusters', 'Name', ['Name', 'Status', 'NodeType', 'NumberOfShards', 'EngineVersion'], { del: ['DeleteCluster', 'ClusterName'] })],
  },
  {
    id: 'dax', sdk: 'dax', name: 'DynamoDB Accelerator', category: 'Database', description: 'Inspect caching clusters used by table clients.',
    resources: [r('clusters', 'Clusters', 'DescribeClusters', 'Clusters', 'ClusterName', ['ClusterName', 'Status', 'NodeType', 'TotalNodes', 'ActiveNodes'], { del: ['DeleteCluster', 'ClusterName'] })],
  },
  {
    id: 'keyspaces', sdk: 'keyspaces', name: 'Keyspaces', category: 'Database', description: 'Explore keyspaces and their wide-column tables.',
    resources: [r('keyspaces', 'Keyspaces', 'ListKeyspaces', 'keyspaces', 'keyspaceName', ['keyspaceName', 'replicationStrategy', 'resourceArn'],
      { get: ['GetKeyspace', 'keyspaceName'], del: ['DeleteKeyspace', 'keyspaceName'], create: ['CreateKeyspace', named('keyspaceName', 'my_keyspace')] })],
  },

  // Networking & Content Delivery
  {
    id: 'elbv2', sdk: 'elastic-load-balancing-v2', name: 'Load Balancing', category: 'Networking & Content Delivery', description: 'Inspect traffic listeners and the targets behind them.',
    resources: [
      r('load-balancers', 'Load balancers', 'DescribeLoadBalancers', 'LoadBalancers', 'LoadBalancerArn', ['LoadBalancerName', 'State.Code', 'Type', 'Scheme', 'DNSName', 'VpcId', 'CreatedTime'],
        { get: ['DescribeLoadBalancers', 'LoadBalancerArns[]', 'LoadBalancers.0'], del: ['DeleteLoadBalancer', 'LoadBalancerArn'] }),
      r('target-groups', 'Target groups', 'DescribeTargetGroups', 'TargetGroups', 'TargetGroupArn', ['TargetGroupName', 'Protocol', 'Port', 'TargetType', 'VpcId'],
        { get: ['DescribeTargetGroups', 'TargetGroupArns[]', 'TargetGroups.0'], del: ['DeleteTargetGroup', 'TargetGroupArn'] }),
    ],
  },
  {
    id: 'elb', sdk: 'elastic-load-balancing', name: 'Classic Load Balancers', category: 'Networking & Content Delivery', description: 'Find classic load balancers and their registered instances.',
    resources: [r('load-balancers', 'Load balancers', 'DescribeLoadBalancers', 'LoadBalancerDescriptions', 'LoadBalancerName', ['LoadBalancerName', 'DNSName', 'Scheme', 'VPCId', 'CreatedTime'],
      { del: ['DeleteLoadBalancer', 'LoadBalancerName'] })],
  },
  {
    id: 'route53', sdk: 'route-53', name: 'Route 53', category: 'Networking & Content Delivery', description: 'Review hosted zones and DNS records.',
    resources: [
      r('hosted-zones', 'Hosted zones', 'ListHostedZones', 'HostedZones', 'Id', ['Name', 'Id', 'Config.PrivateZone', 'ResourceRecordSetCount', 'Config.Comment'],
        { get: ['GetHostedZone', 'Id'], del: ['DeleteHostedZone', 'Id'], create: ['CreateHostedZone', { Name: 'example.com', CallerReference: 'console-1' }] }),
      r('health-checks', 'Health checks', 'ListHealthChecks', 'HealthChecks', 'Id', ['Id', 'HealthCheckConfig.Type', 'HealthCheckConfig.FullyQualifiedDomainName'], { del: ['DeleteHealthCheck', 'HealthCheckId'] }),
    ],
  },
  {
    id: 'cloudfront', sdk: 'cloudfront', name: 'CloudFront', category: 'Networking & Content Delivery', description: 'Check distributions and the origins they reference.',
    resources: [
      r('distributions', 'Distributions', 'ListDistributions', 'DistributionList.Items', 'Id', ['Id', 'DomainName', 'Status', 'Enabled', 'Comment', 'LastModifiedTime'], { get: ['GetDistribution', 'Id', 'Distribution'] }),
      r('functions', 'Functions', 'ListFunctions', 'FunctionList.Items', 'Name', ['Name', 'Status', 'FunctionMetadata.Stage', 'FunctionMetadata.LastModifiedTime']),
    ],
  },
  {
    id: 'apigateway', sdk: 'api-gateway', name: 'API Gateway', category: 'Networking & Content Delivery', description: 'Explore REST endpoints, stages, and deployments.',
    resources: [
      r('rest-apis', 'REST APIs', 'GetRestApis', 'items', 'id', ['name', 'id', 'description', 'endpointConfiguration.types', 'createdDate'],
        { get: ['GetRestApi', 'restApiId'], del: ['DeleteRestApi', 'restApiId'], create: ['CreateRestApi', named('name', 'my-api')] }),
      r('api-keys', 'API keys', 'GetApiKeys', 'items', 'id', ['name', 'id', 'enabled', 'createdDate'], { del: ['DeleteApiKey', 'apiKey'] }),
      r('usage-plans', 'Usage plans', 'GetUsagePlans', 'items', 'id', ['name', 'id', 'description'], { del: ['DeleteUsagePlan', 'usagePlanId'] }),
    ],
  },
  {
    id: 'apigatewayv2', sdk: 'apigatewayv2', name: 'API Gateway (HTTP & WebSocket)', category: 'Networking & Content Delivery', description: 'Inspect HTTP routes and WebSocket endpoints.',
    resources: [r('apis', 'APIs', 'GetApis', 'Items', 'ApiId', ['Name', 'ApiId', 'ProtocolType', 'ApiEndpoint', 'CreatedDate'],
      { get: ['GetApi', 'ApiId'], del: ['DeleteApi', 'ApiId'], create: ['CreateApi', { Name: 'my-http-api', ProtocolType: 'HTTP' }] })],
  },
  {
    id: 'directconnect', sdk: 'direct-connect', name: 'Direct Connect', category: 'Networking & Content Delivery', description: 'Look up dedicated network links and interfaces.',
    resources: [
      r('connections', 'Connections', 'DescribeConnections', 'connections', 'connectionId', ['connectionName', 'connectionId', 'connectionState', 'bandwidth', 'location'], { del: ['DeleteConnection', 'connectionId'] }),
      r('gateways', 'Direct Connect gateways', 'DescribeDirectConnectGateways', 'directConnectGateways', 'directConnectGatewayId', ['directConnectGatewayName', 'directConnectGatewayId', 'directConnectGatewayState', 'amazonSideAsn']),
    ],
  },
  {
    id: 'cloudmap', sdk: 'servicediscovery', name: 'Cloud Map', category: 'Networking & Content Delivery', description: 'Browse namespaces used to locate service instances.',
    resources: [
      r('namespaces', 'Namespaces', 'ListNamespaces', 'Namespaces', 'Id', ['Name', 'Id', 'Type', 'ServiceCount', 'CreateDate'], { get: ['GetNamespace', 'Id', 'Namespace'], del: ['DeleteNamespace', 'Id'] }),
      r('services', 'Services', 'ListServices', 'Services', 'Id', ['Name', 'Id', 'InstanceCount', 'CreateDate'], { get: ['GetService', 'Id', 'Service'], del: ['DeleteService', 'Id'] }),
    ],
  },

  // Application Integration
  {
    id: 'sqs', sdk: 'sqs', name: 'Simple Queue Service', category: 'Application Integration', description: 'Open a queue to send, receive, or remove test messages.',
    resources: [], links: [{ text: 'Queues', href: '/sqs' }], count: ['ListQueues', 'QueueUrls'],
  },
  {
    id: 'sns', sdk: 'sns', name: 'Simple Notification Service', category: 'Application Integration', description: 'Review subscriptions or publish a test message to a topic.',
    resources: [
      r('subscriptions', 'Subscriptions', 'ListSubscriptions', 'Subscriptions', 'SubscriptionArn', ['SubscriptionArn', 'Protocol', 'Endpoint', 'TopicArn'],
        { get: ['GetSubscriptionAttributes', 'SubscriptionArn', 'Attributes'], del: ['Unsubscribe', 'SubscriptionArn'] }),
    ],
    links: [{ text: 'Topics', href: '/sns' }],
    count: ['ListTopics', 'Topics'],
  },
  {
    id: 'eventbridge', sdk: 'eventbridge', name: 'EventBridge', category: 'Application Integration', description: 'Trace event routing through buses and rules.',
    resources: [
      r('event-buses', 'Event buses', 'ListEventBuses', 'EventBuses', 'Name', ['Name', 'Arn', 'Description', 'CreationTime'],
        { get: ['DescribeEventBus', 'Name'], del: ['DeleteEventBus', 'Name'], create: ['CreateEventBus', named('Name', 'my-bus')] }),
      r('rules', 'Rules', 'ListRules', 'Rules', 'Name', ['Name', 'State', 'EventBusName', 'ScheduleExpression', 'Description'], { get: ['DescribeRule', 'Name'], del: ['DeleteRule', 'Name'] }),
      r('archives', 'Archives', 'ListArchives', 'Archives', 'ArchiveName', ['ArchiveName', 'State', 'EventSourceArn', 'EventCount', 'CreationTime'], { get: ['DescribeArchive', 'ArchiveName'], del: ['DeleteArchive', 'ArchiveName'] }),
      r('connections', 'Connections', 'ListConnections', 'Connections', 'Name', ['Name', 'ConnectionState', 'AuthorizationType', 'CreationTime'], { get: ['DescribeConnection', 'Name'], del: ['DeleteConnection', 'Name'] }),
    ],
  },
  {
    id: 'scheduler', sdk: 'scheduler', name: 'EventBridge Scheduler', category: 'Application Integration', description: 'Find schedules that trigger tasks at a specified time.',
    resources: [
      r('schedules', 'Schedules', 'ListSchedules', 'Schedules', 'Name', ['Name', 'State', 'GroupName', 'Target.Arn', 'CreationDate'], { get: ['GetSchedule', 'Name'], del: ['DeleteSchedule', 'Name'] }),
      r('schedule-groups', 'Schedule groups', 'ListScheduleGroups', 'ScheduleGroups', 'Name', ['Name', 'State', 'CreationDate'],
        { get: ['GetScheduleGroup', 'Name'], del: ['DeleteScheduleGroup', 'Name'], create: ['CreateScheduleGroup', named('Name', 'my-group')] }),
    ],
  },
  {
    id: 'pipes', sdk: 'pipes', name: 'EventBridge Pipes', category: 'Application Integration', description: 'Inspect connections between event sources and targets.',
    resources: [r('pipes', 'Pipes', 'ListPipes', 'Pipes', 'Name', ['Name', 'CurrentState', 'Source', 'Target', 'CreationTime'], { get: ['DescribePipe', 'Name'], del: ['DeletePipe', 'Name'] })],
  },
  {
    id: 'states', sdk: 'sfn', name: 'Step Functions', category: 'Application Integration', description: 'Review state machines and their execution records.',
    resources: [
      r('state-machines', 'State machines', 'ListStateMachines', 'stateMachines', 'stateMachineArn', ['name', 'type', 'creationDate'],
        { get: ['DescribeStateMachine', 'stateMachineArn'], del: ['DeleteStateMachine', 'stateMachineArn'] }),
      r('activities', 'Activities', 'ListActivities', 'activities', 'activityArn', ['name', 'activityArn', 'creationDate'],
        { get: ['DescribeActivity', 'activityArn'], del: ['DeleteActivity', 'activityArn'], create: ['CreateActivity', named('name', 'my-activity')] }),
    ],
  },
  {
    id: 'amazon-mq', sdk: 'mq', name: 'MQ', category: 'Application Integration', description: 'Check message brokers and their engine settings.',
    resources: [r('brokers', 'Brokers', 'ListBrokers', 'BrokerSummaries', 'BrokerId', ['BrokerName', 'BrokerState', 'EngineType', 'DeploymentMode', 'HostInstanceType', 'Created'],
      { get: ['DescribeBroker', 'BrokerId'], del: ['DeleteBroker', 'BrokerId'] })],
  },
  {
    id: 'ses', sdk: 'sesv2', name: 'Simple Email Service', category: 'Application Integration', description: 'Inspect mail identities and delivery settings.',
    resources: [
      r('identities', 'Identities', 'ListEmailIdentities', 'EmailIdentities', 'IdentityName', ['IdentityName', 'IdentityType', 'VerificationStatus', 'SendingEnabled'],
        { get: ['GetEmailIdentity', 'EmailIdentity'], del: ['DeleteEmailIdentity', 'EmailIdentity'], create: ['CreateEmailIdentity', { EmailIdentity: 'me@example.com' }] }),
      r('configuration-sets', 'Configuration sets', 'ListConfigurationSets', 'ConfigurationSets', 'ConfigurationSetName', ['ConfigurationSetName'],
        { get: ['GetConfigurationSet', 'ConfigurationSetName'], del: ['DeleteConfigurationSet', 'ConfigurationSetName'], create: ['CreateConfigurationSet', named('ConfigurationSetName', 'my-set')] }),
    ],
  },

  // Analytics
  {
    id: 'kinesis', sdk: 'kinesis', name: 'Kinesis Data Streams', category: 'Analytics', description: 'Review streams that accept ordered records.',
    resources: [r('streams', 'Data streams', 'ListStreams', 'StreamNames', 'StreamName', ['StreamName'],
      { get: ['DescribeStreamSummary', 'StreamName', 'StreamDescriptionSummary'], del: ['DeleteStream', 'StreamName'], create: ['CreateStream', { StreamName: 'my-stream', ShardCount: 1 }] })],
  },
  {
    id: 'firehose', sdk: 'firehose', name: 'Data Firehose', category: 'Analytics', description: 'Find delivery streams and their output locations.',
    resources: [r('streams', 'Firehose streams', 'ListDeliveryStreams', 'DeliveryStreamNames', 'DeliveryStreamName', ['DeliveryStreamName'],
      { get: ['DescribeDeliveryStream', 'DeliveryStreamName', 'DeliveryStreamDescription'], del: ['DeleteDeliveryStream', 'DeliveryStreamName'] })],
  },
  {
    id: 'flink', sdk: 'kinesis-analytics-v2', name: 'Managed Apache Flink', category: 'Analytics', description: 'Inspect applications that process incoming records.',
    resources: [r('applications', 'Applications', 'ListApplications', 'ApplicationSummaries', 'ApplicationName', ['ApplicationName', 'ApplicationStatus', 'RuntimeEnvironment', 'ApplicationVersionId'],
      { get: ['DescribeApplication', 'ApplicationName', 'ApplicationDetail'] })],
  },
  {
    id: 'kinesisvideo', sdk: 'kinesis-video', name: 'Kinesis Video Streams', category: 'Media Services', description: 'Look up video streams and retention settings.',
    resources: [r('streams', 'Video streams', 'ListStreams', 'StreamInfoList', 'StreamName', ['StreamName', 'Status', 'DataRetentionInHours', 'CreationTime'],
      { create: ['CreateStream', named('StreamName', 'my-video-stream')] })],
  },
  {
    id: 'glue', sdk: 'glue', name: 'Glue', category: 'Analytics', description: 'Browse data catalogs and transformation jobs.',
    resources: [
      r('databases', 'Databases', 'GetDatabases', 'DatabaseList', 'Name', ['Name', 'Description', 'LocationUri', 'CreateTime'],
        { get: ['GetDatabase', 'Name', 'Database'], del: ['DeleteDatabase', 'Name'], create: ['CreateDatabase', { DatabaseInput: { Name: 'my_database' } }] }),
      r('crawlers', 'Crawlers', 'GetCrawlers', 'Crawlers', 'Name', ['Name', 'State', 'DatabaseName', 'LastUpdated'], { get: ['GetCrawler', 'Name', 'Crawler'], del: ['DeleteCrawler', 'Name'] }),
      r('jobs', 'ETL jobs', 'GetJobs', 'Jobs', 'Name', ['Name', 'Role', 'GlueVersion', 'CreatedOn', 'LastModifiedOn'], { get: ['GetJob', 'JobName', 'Job'], del: ['DeleteJob', 'JobName'] }),
      r('connections', 'Connections', 'GetConnections', 'ConnectionList', 'Name', ['Name', 'ConnectionType', 'CreationTime'], { get: ['GetConnection', 'Name', 'Connection'], del: ['DeleteConnection', 'ConnectionName'] }),
    ],
  },
  {
    id: 'athena', sdk: 'athena', name: 'Athena', category: 'Analytics', description: 'Inspect workgroups and saved SQL queries.',
    resources: [
      r('workgroups', 'Workgroups', 'ListWorkGroups', 'WorkGroups', 'Name', ['Name', 'State', 'Description', 'EngineVersion.EffectiveEngineVersion', 'CreationTime'],
        { get: ['GetWorkGroup', 'WorkGroup', 'WorkGroup'], del: ['DeleteWorkGroup', 'WorkGroup', { RecursiveDeleteOption: true }], create: ['CreateWorkGroup', named('Name', 'my-workgroup')] }),
      r('data-sources', 'Data sources', 'ListDataCatalogs', 'DataCatalogsSummary', 'CatalogName', ['CatalogName', 'Type', 'Status'], { get: ['GetDataCatalog', 'Name', 'DataCatalog'] }),
    ],
  },
  {
    id: 'emr', sdk: 'emr', name: 'EMR', category: 'Analytics', description: 'Review clusters and processing steps.',
    resources: [r('clusters', 'Clusters', 'ListClusters', 'Clusters', 'Id', ['Name', 'Id', 'Status.State', 'Status.Timeline.CreationDateTime', 'NormalizedInstanceHours'],
      { get: ['DescribeCluster', 'ClusterId', 'Cluster'] })],
  },
  {
    id: 'emr-serverless', sdk: 'emr-serverless', name: 'EMR Serverless', category: 'Analytics', description: 'Inspect analytics applications and job runs.',
    resources: [r('applications', 'Applications', 'ListApplications', 'applications', 'id', ['name', 'id', 'type', 'state', 'releaseLabel', 'createdAt'],
      { get: ['GetApplication', 'applicationId', 'application'], del: ['DeleteApplication', 'applicationId'] })],
  },
  {
    id: 'emr-containers', sdk: 'emr-containers', name: 'EMR on EKS', category: 'Analytics', description: 'Find virtual clusters associated with Kubernetes jobs.',
    resources: [r('virtual-clusters', 'Virtual clusters', 'ListVirtualClusters', 'virtualClusters', 'id', ['name', 'id', 'state', 'createdAt'],
      { get: ['DescribeVirtualCluster', 'id', 'virtualCluster'], del: ['DeleteVirtualCluster', 'id'] })],
  },
  {
    id: 'msk', sdk: 'kafka', name: 'Managed Streaming for Apache Kafka', category: 'Analytics', description: 'Review clusters for Kafka workloads.',
    resources: [r('clusters', 'Clusters', 'ListClustersV2', 'ClusterInfoList', 'ClusterArn', ['ClusterName', 'State', 'ClusterType', 'CurrentVersion', 'CreationTime'],
      { get: ['DescribeClusterV2', 'ClusterArn', 'ClusterInfo'], del: ['DeleteCluster', 'ClusterArn'] })],
  },
  {
    id: 'opensearch', sdk: 'opensearch', name: 'OpenSearch Service', category: 'Analytics', description: 'Inspect domains used for search indexes.',
    resources: [r('domains', 'Domains', 'ListDomainNames', 'DomainNames', 'DomainName', ['DomainName', 'EngineType'],
      { get: ['DescribeDomain', 'DomainName', 'DomainStatus'], del: ['DeleteDomain', 'DomainName'], create: ['CreateDomain', named('DomainName', 'my-domain')] })],
  },
  {
    id: 'redshift', sdk: 'redshift', name: 'Redshift', category: 'Analytics', description: 'Check warehouse clusters and database settings.',
    resources: [r('clusters', 'Provisioned clusters', 'DescribeClusters', 'Clusters', 'ClusterIdentifier', ['ClusterIdentifier', 'ClusterStatus', 'NodeType', 'NumberOfNodes', 'DBName', 'ClusterCreateTime'],
      { get: ['DescribeClusters', 'ClusterIdentifier', 'Clusters.0'], del: ['DeleteCluster', 'ClusterIdentifier', { SkipFinalClusterSnapshot: true }] })],
  },
  {
    id: 'redshift-serverless', sdk: 'redshift-serverless', name: 'Redshift Serverless', category: 'Analytics', description: 'Review warehouse workgroups and namespaces.',
    resources: [
      r('workgroups', 'Workgroups', 'ListWorkgroups', 'workgroups', 'workgroupName', ['workgroupName', 'status', 'namespaceName', 'baseCapacity', 'creationDate'],
        { get: ['GetWorkgroup', 'workgroupName', 'workgroup'], del: ['DeleteWorkgroup', 'workgroupName'] }),
      r('namespaces', 'Namespaces', 'ListNamespaces', 'namespaces', 'namespaceName', ['namespaceName', 'status', 'dbName', 'creationDate'],
        { get: ['GetNamespace', 'namespaceName', 'namespace'], del: ['DeleteNamespace', 'namespaceName'], create: ['CreateNamespace', named('namespaceName', 'my-namespace')] }),
    ],
  },

  // Security, Identity, & Compliance
  {
    id: 'iam', sdk: 'iam', name: 'IAM', category: 'Security, Identity, & Compliance', description: 'Inspect identities, roles, and policy documents.',
    resources: [
      r('groups', 'User groups', 'ListGroups', 'Groups', 'GroupName', ['GroupName', 'Arn', 'CreateDate'], { get: ['GetGroup', 'GroupName'], del: ['DeleteGroup', 'GroupName'], create: ['CreateGroup', named('GroupName', 'my-group')] }),
      r('identity-providers', 'Identity providers', 'ListOpenIDConnectProviders', 'OpenIDConnectProviderList', 'Arn', ['Arn'], { get: ['GetOpenIDConnectProvider', 'OpenIDConnectProviderArn'] }),
      r('instance-profiles', 'Instance profiles', 'ListInstanceProfiles', 'InstanceProfiles', 'InstanceProfileName', ['InstanceProfileName', 'Arn', 'CreateDate'],
        { del: ['DeleteInstanceProfile', 'InstanceProfileName'] }),
    ],
    links: [{ text: 'Users', href: '/iam?tab=users' }, { text: 'Roles', href: '/iam?tab=roles' }, { text: 'Policies', href: '/iam?tab=policies' }],
    count: ['ListRoles', 'Roles'],
  },
  {
    id: 'kms', sdk: 'kms', name: 'Key Management Service', category: 'Security, Identity, & Compliance', description: 'Look up encryption keys by identifier or alias.',
    resources: [
      r('keys', 'Customer managed keys', 'ListKeys', 'Keys', 'KeyId', ['KeyId', 'KeyArn'],
        { get: ['DescribeKey', 'KeyId', 'KeyMetadata'], del: ['ScheduleKeyDeletion', 'KeyId', { PendingWindowInDays: 7 }], create: ['CreateKey', { Description: 'My key' }] }),
      r('aliases', 'Aliases', 'ListAliases', 'Aliases', 'AliasName', ['AliasName', 'TargetKeyId', 'CreationDate'], { del: ['DeleteAlias', 'AliasName'] }),
    ],
  },
  {
    id: 'secretsmanager', sdk: 'secrets-manager', name: 'Secrets Manager', category: 'Security, Identity, & Compliance', description: 'Open a secret to review or replace its local value.',
    resources: [], links: [{ text: 'Secrets', href: '/secrets' }], aliases: ['secrets'], count: ['ListSecrets', 'SecretList'],
  },
  {
    id: 'acm', sdk: 'acm', name: 'Certificate Manager', category: 'Security, Identity, & Compliance', description: 'Check certificate names and issuance status.',
    resources: [r('certificates', 'Certificates', 'ListCertificates', 'CertificateSummaryList', 'CertificateArn', ['DomainName', 'Status', 'Type', 'InUse', 'RenewalEligibility', 'NotAfter'],
      { get: ['DescribeCertificate', 'CertificateArn', 'Certificate'], del: ['DeleteCertificate', 'CertificateArn'], create: ['RequestCertificate', { DomainName: 'example.com', ValidationMethod: 'DNS' }] })],
  },
  {
    id: 'acm-pca', sdk: 'acm-pca', name: 'Private Certificate Authority', category: 'Security, Identity, & Compliance', description: 'Inspect issuers for private certificates.',
    resources: [r('authorities', 'Private CAs', 'ListCertificateAuthorities', 'CertificateAuthorities', 'Arn', ['Arn', 'Type', 'Status', 'CreatedAt', 'NotAfter'],
      { get: ['DescribeCertificateAuthority', 'CertificateAuthorityArn', 'CertificateAuthority'], del: ['DeleteCertificateAuthority', 'CertificateAuthorityArn'] })],
  },
  {
    id: 'cognito', sdk: 'cognito-identity-provider', name: 'Cognito', category: 'Security, Identity, & Compliance', description: 'Review user directories for application sign-in.',
    resources: [r('user-pools', 'User pools', 'ListUserPools', 'UserPools', 'Id', ['Name', 'Id', 'Status', 'CreationDate', 'LastModifiedDate'],
      { input: { MaxResults: 60 }, get: ['DescribeUserPool', 'UserPoolId', 'UserPool'], del: ['DeleteUserPool', 'UserPoolId'], create: ['CreateUserPool', named('PoolName', 'my-user-pool')] })],
  },
  {
    id: 'cognito-identity', sdk: 'cognito-identity', name: 'Cognito Identity Pools', category: 'Security, Identity, & Compliance', description: 'Inspect identity pools used by application clients.',
    resources: [r('identity-pools', 'Identity pools', 'ListIdentityPools', 'IdentityPools', 'IdentityPoolId', ['IdentityPoolName', 'IdentityPoolId'],
      { input: { MaxResults: 60 }, get: ['DescribeIdentityPool', 'IdentityPoolId'], del: ['DeleteIdentityPool', 'IdentityPoolId'], create: ['CreateIdentityPool', { IdentityPoolName: 'my_pool', AllowUnauthenticatedIdentities: false }] })],
  },
  {
    id: 'wafv2', sdk: 'wafv2', name: 'WAF & Shield', category: 'Security, Identity, & Compliance', description: 'Review request filters and web access lists.',
    resources: [
      r('web-acls', 'Web ACLs', 'ListWebACLs', 'WebACLs', 'Id', ['Name', 'Id', 'Description', 'ARN'], { input: { Scope: 'REGIONAL' } }),
      r('ip-sets', 'IP sets', 'ListIPSets', 'IPSets', 'Id', ['Name', 'Id', 'Description', 'ARN'], { input: { Scope: 'REGIONAL' } }),
      r('rule-groups', 'Rule groups', 'ListRuleGroups', 'RuleGroups', 'Id', ['Name', 'Id', 'Description', 'ARN'], { input: { Scope: 'REGIONAL' } }),
    ],
  },
  {
    id: 'guardduty', sdk: 'guardduty', name: 'GuardDuty', category: 'Security, Identity, & Compliance', description: 'Check detectors and their reported findings.',
    resources: [r('detectors', 'Detectors', 'ListDetectors', 'DetectorIds', 'DetectorId', ['DetectorId'],
      { get: ['GetDetector', 'DetectorId'], del: ['DeleteDetector', 'DetectorId'], create: ['CreateDetector', { Enable: true }] })],
  },
  {
    id: 'ram', sdk: 'ram', name: 'Resource Access Manager', category: 'Security, Identity, & Compliance', description: 'Inspect resource shares and associated principals.',
    resources: [r('shares', 'Resource shares', 'GetResourceShares', 'resourceShares', 'resourceShareArn', ['name', 'status', 'allowExternalPrincipals', 'creationTime'],
      { input: { resourceOwner: 'SELF' }, del: ['DeleteResourceShare', 'resourceShareArn'], create: ['CreateResourceShare', named('name', 'my-share')] })],
  },
  {
    id: 'sso', sdk: 'sso-admin', name: 'IAM Identity Center', category: 'Security, Identity, & Compliance', description: 'Review identity center instances and access assignments.',
    resources: [r('instances', 'Instances', 'ListInstances', 'Instances', 'InstanceArn', ['Name', 'InstanceArn', 'IdentityStoreId', 'Status', 'CreatedDate'])],
  },
  {
    id: 'cloudhsm', sdk: 'cloudhsm-v2', name: 'CloudHSM', category: 'Security, Identity, & Compliance', description: 'Find clusters that contain hardware-backed keys.',
    resources: [r('clusters', 'Clusters', 'DescribeClusters', 'Clusters', 'ClusterId', ['ClusterId', 'State', 'HsmType', 'VpcId', 'CreateTimestamp'], { del: ['DeleteCluster', 'ClusterId'] })],
  },
  {
    id: 'signer', sdk: 'signer', name: 'Signer', category: 'Security, Identity, & Compliance', description: 'Look up signing profiles for software packages.',
    resources: [r('profiles', 'Signing profiles', 'ListSigningProfiles', 'profiles', 'profileName', ['profileName', 'platformDisplayName', 'status', 'profileVersion'],
      { get: ['GetSigningProfile', 'profileName'], del: ['CancelSigningProfile', 'profileName'] })],
  },

  // Management & Governance
  {
    id: 'cloudwatch', sdk: 'cloudwatch', name: 'CloudWatch', category: 'Management & Governance', description: 'Review alarms, log groups, and individual log events.',
    resources: [
      r('alarms', 'All alarms', 'DescribeAlarms', 'MetricAlarms', 'AlarmName', ['AlarmName', 'StateValue', 'MetricName', 'Namespace', 'StateUpdatedTimestamp'],
        { get: ['DescribeAlarms', 'AlarmNames[]', 'MetricAlarms.0'], del: ['DeleteAlarms', 'AlarmNames[]'] }),
      r('dashboards', 'Dashboards', 'ListDashboards', 'DashboardEntries', 'DashboardName', ['DashboardName', 'LastModified', 'Size'],
        { get: ['GetDashboard', 'DashboardName'], del: ['DeleteDashboards', 'DashboardNames[]'] }),
      r('metrics', 'All metrics', 'ListMetrics', 'Metrics', '', ['Namespace', 'MetricName', 'Dimensions'], { noDetail: true }),
    ],
    links: [{ text: 'Log management', href: '/logs' }, { text: 'Logs Insights', href: '/logs-insights' }],
    aliases: ['logs', 'logs-insights'],
    count: ['DescribeAlarms', 'MetricAlarms'],
  },
  {
    id: 'cloudformation', sdk: 'cloudformation', name: 'CloudFormation', category: 'Management & Governance', description: 'Inspect stacks built from infrastructure templates.',
    resources: [
      r('stacks', 'Stacks', 'DescribeStacks', 'Stacks', 'StackName', ['StackName', 'StackStatus', 'CreationTime', 'Description'],
        { get: ['DescribeStacks', 'StackName', 'Stacks.0'], del: ['DeleteStack', 'StackName'] }),
      r('exports', 'Exports', 'ListExports', 'Exports', 'Name', ['Name', 'Value', 'ExportingStackId'], { noDetail: true }),
    ],
  },
  {
    id: 'cloudtrail', sdk: 'cloudtrail', name: 'CloudTrail', category: 'Management & Governance', description: 'Look up trails configured to record API activity.',
    resources: [
      r('trails', 'Trails', 'DescribeTrails', 'trailList', 'Name', ['Name', 'HomeRegion', 'IsMultiRegionTrail', 'S3BucketName'], { get: ['GetTrail', 'Name', 'Trail'], del: ['DeleteTrail', 'Name'] }),
      r('event-data-stores', 'Event data stores', 'ListEventDataStores', 'EventDataStores', 'EventDataStoreArn', ['Name', 'Status', 'CreatedTimestamp'], { get: ['GetEventDataStore', 'EventDataStore'] }),
    ],
  },
  {
    id: 'config', sdk: 'config-service', name: 'Config', category: 'Management & Governance', description: 'Check configuration recorders and evaluation rules.',
    resources: [
      r('rules', 'Rules', 'DescribeConfigRules', 'ConfigRules', 'ConfigRuleName', ['ConfigRuleName', 'ConfigRuleState', 'Source.Owner', 'Source.SourceIdentifier'], { del: ['DeleteConfigRule', 'ConfigRuleName'] }),
      r('recorders', 'Recorders', 'DescribeConfigurationRecorders', 'ConfigurationRecorders', 'name', ['name', 'roleARN'], { del: ['DeleteConfigurationRecorder', 'ConfigurationRecorderName'] }),
    ],
  },
  {
    id: 'systems-manager', sdk: 'ssm', name: 'Systems Manager', category: 'Management & Governance', description: 'Inspect parameters and operational documents.',
    resources: [
      r('documents', 'Documents', 'ListDocuments', 'DocumentIdentifiers', 'Name', ['Name', 'DocumentType', 'Owner', 'PlatformTypes', 'DocumentVersion'],
        { input: { Filters: [{ Key: 'Owner', Values: ['Self'] }] }, get: ['DescribeDocument', 'Name', 'Document'], del: ['DeleteDocument', 'Name'] }),
    ],
    links: [{ text: 'Parameter Store', href: '/ssm' }],
    aliases: ['ssm'],
    count: ['DescribeParameters', 'Parameters'],
  },
  {
    id: 'organizations', sdk: 'organizations', name: 'Organizations', category: 'Management & Governance', description: 'Browse account groupings and organizational policies.',
    resources: [
      r('organization', 'Organization', 'DescribeOrganization', 'Organization', 'Id', ['Id', 'Arn', 'MasterAccountEmail', 'FeatureSet'], { noDetail: true }),
    ],
  },
  {
    id: 'resource-groups', sdk: 'resource-groups', name: 'Resource Groups', category: 'Management & Governance', description: 'Review groups defined by resource queries.',
    resources: [r('groups', 'Groups', 'ListGroups', 'GroupIdentifiers', 'GroupName', ['GroupName', 'GroupArn'], { get: ['GetGroup', 'Group', 'Group'], del: ['DeleteGroup', 'Group'] })],
  },
  {
    id: 'tag-editor', sdk: 'resource-groups-tagging-api', name: 'Tag Editor', category: 'Management & Governance', description: 'Locate resources by their assigned tags.',
    resources: [r('resources', 'Tagged resources', 'GetResources', 'ResourceTagMappingList', 'ResourceARN', ['ResourceARN', 'Tags'], { noDetail: true })],
  },
  {
    id: 'servicecatalog', sdk: 'service-catalog', name: 'Service Catalog', category: 'Management & Governance', description: 'Explore portfolios and the products they contain.',
    resources: [r('portfolios', 'Portfolios', 'ListPortfolios', 'PortfolioDetails', 'Id', ['DisplayName', 'Id', 'ProviderName', 'CreatedTime'],
      { get: ['DescribePortfolio', 'Id', 'PortfolioDetail'], del: ['DeletePortfolio', 'Id'] })],
  },
  {
    id: 'servicequotas', sdk: 'service-quotas', name: 'Service Quotas', category: 'Management & Governance', description: 'Look up limits for a selected service.',
    resources: [r('services', 'Cloud services', 'ListServices', 'Services', 'ServiceCode', ['ServiceName', 'ServiceCode'], { noDetail: true })],
  },
  {
    id: 'xray', sdk: 'xray', name: 'X-Ray', category: 'Developer Tools', description: 'Review trace groups and sampling rules.',
    resources: [
      r('groups', 'Groups', 'GetGroups', 'Groups', 'GroupName', ['GroupName', 'FilterExpression', 'GroupARN'], { get: ['GetGroup', 'GroupName', 'Group'], del: ['DeleteGroup', 'GroupName'] }),
      r('sampling-rules', 'Sampling rules', 'GetSamplingRules', 'SamplingRuleRecords', 'SamplingRule.RuleName', ['SamplingRule.RuleName', 'SamplingRule.Priority', 'SamplingRule.FixedRate', 'SamplingRule.ReservoirSize'],
        { noDetail: true }),
    ],
  },
  {
    id: 'appconfig', sdk: 'appconfig', name: 'AppConfig', category: 'Management & Governance', description: 'Find configuration profiles for application environments.',
    resources: [r('applications', 'Applications', 'ListApplications', 'Items', 'Id', ['Name', 'Id', 'Description'],
      { get: ['GetApplication', 'ApplicationId'], del: ['DeleteApplication', 'ApplicationId'], create: ['CreateApplication', named('Name', 'my-app')] })],
  },

  // Developer Tools
  {
    id: 'codecommit', sdk: 'codecommit', name: 'CodeCommit', category: 'Developer Tools', description: 'Browse repositories used for source control.',
    resources: [r('repositories', 'Repositories', 'ListRepositories', 'repositories', 'repositoryName', ['repositoryName', 'repositoryId'],
      { get: ['GetRepository', 'repositoryName', 'repositoryMetadata'], del: ['DeleteRepository', 'repositoryName'], create: ['CreateRepository', named('repositoryName', 'my-repo')] })],
  },
  {
    id: 'codebuild', sdk: 'codebuild', name: 'CodeBuild', category: 'Developer Tools', description: 'Inspect build projects and their execution settings.',
    resources: [r('projects', 'Build projects', 'ListProjects', 'projects', 'name', ['name', 'description', 'source.type', 'environment.image', 'created'],
      { expand: ['BatchGetProjects', 'names', 'projects'], get: ['BatchGetProjects', 'names[]', 'projects.0'], del: ['DeleteProject', 'name'] })],
  },
  {
    id: 'codepipeline', sdk: 'codepipeline', name: 'CodePipeline', category: 'Developer Tools', description: 'Review the stages of a release pipeline.',
    resources: [r('pipelines', 'Pipelines', 'ListPipelines', 'pipelines', 'name', ['name', 'pipelineType', 'executionMode', 'version', 'updated'],
      { get: ['GetPipeline', 'name', 'pipeline'], del: ['DeletePipeline', 'name'] })],
  },
  {
    id: 'codeartifact', sdk: 'codeartifact', name: 'CodeArtifact', category: 'Developer Tools', description: 'Look up package repositories within a domain.',
    resources: [
      r('domains', 'Domains', 'ListDomains', 'domains', 'name', ['name', 'owner', 'status', 'createdTime'], { get: ['DescribeDomain', 'domain', 'domain'], del: ['DeleteDomain', 'domain'], create: ['CreateDomain', named('domain', 'my-domain')] }),
    ],
  },

  // Front-end Web & Mobile
  {
    id: 'amplify', sdk: 'amplify', name: 'Amplify', category: 'Front-end Web & Mobile', description: 'Inspect application branches and hosting settings.',
    resources: [r('apps', 'Apps', 'ListApps', 'apps', 'appId', ['name', 'appId', 'platform', 'defaultDomain', 'createTime'],
      { get: ['GetApp', 'appId', 'app'], del: ['DeleteApp', 'appId'], create: ['CreateApp', named('name', 'my-app')] })],
  },
  {
    id: 'appsync', sdk: 'appsync', name: 'AppSync', category: 'Front-end Web & Mobile', description: 'Review GraphQL endpoints and their data sources.',
    resources: [r('apis', 'APIs', 'ListGraphqlApis', 'graphqlApis', 'apiId', ['name', 'apiId', 'authenticationType', 'apiType', 'uris.GRAPHQL'],
      { get: ['GetGraphqlApi', 'apiId', 'graphqlApi'], del: ['DeleteGraphqlApi', 'apiId'], create: ['CreateGraphqlApi', { name: 'my-api', authenticationType: 'API_KEY' }] })],
  },

  // Machine Learning
  {
    id: 'sagemaker', sdk: 'sagemaker', name: 'SageMaker AI', category: 'Machine Learning', description: 'Find model artifacts and inference endpoints.',
    resources: [
      r('endpoints', 'Endpoints', 'ListEndpoints', 'Endpoints', 'EndpointName', ['EndpointName', 'EndpointStatus', 'CreationTime', 'LastModifiedTime'],
        { get: ['DescribeEndpoint', 'EndpointName'], del: ['DeleteEndpoint', 'EndpointName'] }),
      r('models', 'Models', 'ListModels', 'Models', 'ModelName', ['ModelName', 'ModelArn', 'CreationTime'], { get: ['DescribeModel', 'ModelName'], del: ['DeleteModel', 'ModelName'] }),
      r('training-jobs', 'Training jobs', 'ListTrainingJobs', 'TrainingJobSummaries', 'TrainingJobName', ['TrainingJobName', 'TrainingJobStatus', 'CreationTime'],
        { get: ['DescribeTrainingJob', 'TrainingJobName'] }),
    ],
  },
  {
    id: 'bedrock', sdk: 'bedrock', name: 'Bedrock', category: 'Machine Learning', description: 'Inspect model identifiers and inference settings.',
    resources: [
      r('foundation-models', 'Model catalog', 'ListFoundationModels', 'modelSummaries', 'modelId', ['modelName', 'modelId', 'providerName', 'inputModalities', 'outputModalities'],
        { get: ['GetFoundationModel', 'modelIdentifier', 'modelDetails'] }),
      r('custom-models', 'Custom models', 'ListCustomModels', 'modelSummaries', 'modelArn', ['modelName', 'baseModelName', 'creationTime'], { get: ['GetCustomModel', 'modelIdentifier'] }),
      r('guardrails', 'Guardrails', 'ListGuardrails', 'guardrails', 'id', ['name', 'id', 'status', 'version', 'createdAt'], { get: ['GetGuardrail', 'guardrailIdentifier'], del: ['DeleteGuardrail', 'guardrailIdentifier'] }),
    ],
  },

  // Migration & Transfer
  {
    id: 'dms', sdk: 'database-migration-service', name: 'Database Migration Service', category: 'Migration & Transfer', description: 'Review source endpoints and database replication tasks.',
    resources: [
      r('replication-instances', 'Replication instances', 'DescribeReplicationInstances', 'ReplicationInstances', 'ReplicationInstanceArn',
        ['ReplicationInstanceIdentifier', 'ReplicationInstanceStatus', 'ReplicationInstanceClass', 'EngineVersion'], { del: ['DeleteReplicationInstance', 'ReplicationInstanceArn'] }),
      r('endpoints', 'Endpoints', 'DescribeEndpoints', 'Endpoints', 'EndpointArn', ['EndpointIdentifier', 'EndpointType', 'EngineName', 'Status'], { del: ['DeleteEndpoint', 'EndpointArn'] }),
    ],
  },
  {
    id: 'datasync', sdk: 'datasync', name: 'DataSync', category: 'Migration & Transfer', description: 'Inspect transfer locations and file copy tasks.',
    resources: [
      r('tasks', 'Tasks', 'ListTasks', 'Tasks', 'TaskArn', ['Name', 'Status', 'TaskArn'], { get: ['DescribeTask', 'TaskArn'], del: ['DeleteTask', 'TaskArn'] }),
      r('locations', 'Locations', 'ListLocations', 'Locations', 'LocationArn', ['LocationUri', 'LocationArn'], { del: ['DeleteLocation', 'LocationArn'] }),
    ],
  },
  {
    id: 'transfer', sdk: 'transfer', name: 'Transfer Family', category: 'Migration & Transfer', description: 'Look up file transfer servers and user settings.',
    resources: [r('servers', 'Servers', 'ListServers', 'Servers', 'ServerId', ['ServerId', 'State', 'EndpointType', 'IdentityProviderType', 'UserCount'],
      { get: ['DescribeServer', 'ServerId', 'Server'], del: ['DeleteServer', 'ServerId'], create: ['CreateServer', {}] })],
  },

  // Internet of Things
  {
    id: 'iot', sdk: 'iot', name: 'IoT Core', category: 'Internet of Things', description: 'Browse registered devices and device groups.',
    resources: [
      r('things', 'Things', 'ListThings', 'things', 'thingName', ['thingName', 'thingTypeName', 'version', 'thingArn'],
        { get: ['DescribeThing', 'thingName'], del: ['DeleteThing', 'thingName'], create: ['CreateThing', named('thingName', 'my-thing')] }),
      r('certificates', 'Certificates', 'ListCertificates', 'certificates', 'certificateId', ['certificateId', 'status', 'creationDate'], { get: ['DescribeCertificate', 'certificateId', 'certificateDescription'] }),
    ],
  },

  // Media Services
  {
    id: 'mediatailor', sdk: 'mediatailor', name: 'MediaTailor', category: 'Media Services', description: 'Inspect playback configurations and channel settings.',
    resources: [r('configurations', 'Configurations', 'ListPlaybackConfigurations', 'Items', 'Name', ['Name', 'VideoContentSourceUrl', 'AdDecisionServerUrl'],
      { get: ['GetPlaybackConfiguration', 'Name'], del: ['DeletePlaybackConfiguration', 'Name'] })],
  },

  // Cloud Financial Management
  {
    id: 'billing', sdk: 'billing', name: 'Billing and Cost Management', category: 'Cloud Financial Management', description: 'Look up views that group billing records.',
    resources: [r('billing-views', 'Billing views', 'ListBillingViews', 'billingViews', 'arn', ['name', 'billingViewType', 'description', 'arn'], { get: ['GetBillingView', 'arn', 'billingView'] })],
  },
];

export const serviceById = (id: string | undefined) => CATALOG.find((s) => s.id === id);

/** Multi-field request templates. Empty identifiers require a value from the local account. */
const CREATE_REQUESTS: Record<string, NonNullable<ResourceDef['create']>> = {
  'ec2/launch-templates': ['CreateLaunchTemplate', { LaunchTemplateName: 'my-template', LaunchTemplateData: { InstanceType: 't3.micro' } }],
  'ec2/amis': ['CreateImage', { InstanceId: '', Name: 'my-image', NoReboot: true }],
  'ec2/snapshots': ['CreateSnapshot', { VolumeId: '', Description: 'Volume snapshot' }],
  'vpc/route-tables': ['CreateRouteTable', { VpcId: '' }],
  'vpc/nat-gateways': ['CreateNatGateway', { SubnetId: '', ConnectivityType: 'private' }],
  'vpc/security-groups': ['CreateSecurityGroup', { GroupName: 'my-sg', Description: 'My security group', VpcId: '' }],
  'vpc/network-acls': ['CreateNetworkAcl', { VpcId: '' }],
  'vpc/endpoints': ['CreateVpcEndpoint', { VpcId: '', ServiceName: '', VpcEndpointType: 'Gateway' }],
  'ec2-autoscaling/groups': ['CreateAutoScalingGroup', { AutoScalingGroupName: 'my-group', MinSize: 0, MaxSize: 2, LaunchConfigurationName: '', VPCZoneIdentifier: '' }],
  'ec2-autoscaling/launch-configurations': ['CreateLaunchConfiguration', { LaunchConfigurationName: 'my-config', ImageId: '', InstanceType: 't3.micro' }],
  'lambda/event-source-mappings': ['CreateEventSourceMapping', { FunctionName: '', EventSourceArn: '', Enabled: false }],
  'lightsail/instances': ['CreateInstances', { instanceNames: ['my-instance'], availabilityZone: '', blueprintId: '', bundleId: '' }],
  'batch/job-queues': ['CreateJobQueue', { jobQueueName: 'my-queue', priority: 1, state: 'DISABLED', computeEnvironmentOrder: [{ order: 1, computeEnvironment: '' }] }],
  'batch/compute-environments': ['CreateComputeEnvironment', { computeEnvironmentName: 'my-environment', type: 'UNMANAGED', state: 'DISABLED' }],
  'elasticbeanstalk/environments': ['CreateEnvironment', { ApplicationName: '', EnvironmentName: 'my-environment', SolutionStackName: '' }],
  'ecs/task-definitions': ['RegisterTaskDefinition', { family: 'my-task', containerDefinitions: [{ name: 'app', image: '', memory: 512 }] }],
  'ecr-public/repositories': ['CreateRepository', named('repositoryName', 'my-repository')],
  'eks/clusters': ['CreateCluster', { name: 'my-cluster', roleArn: '', resourcesVpcConfig: { subnetIds: [] } }],
  'efs/access-points': ['CreateAccessPoint', { FileSystemId: '', RootDirectory: { Path: '/' } }],
  'fsx/backups': ['CreateBackup', { FileSystemId: '' }],
  'dynamodb/backups': ['CreateBackup', { TableName: '', BackupName: 'my-backup' }],
  'rds/clusters': ['CreateDBCluster', { DBClusterIdentifier: 'my-cluster', Engine: 'aurora-postgresql', MasterUsername: '', ManageMasterUserPassword: true }],
  'rds/snapshots': ['CreateDBSnapshot', { DBSnapshotIdentifier: 'my-snapshot', DBInstanceIdentifier: '' }],
  'rds/subnet-groups': ['CreateDBSubnetGroup', { DBSubnetGroupName: 'my-subnets', DBSubnetGroupDescription: 'DB subnets', SubnetIds: [] }],
  'rds/parameter-groups': ['CreateDBParameterGroup', { DBParameterGroupName: 'my-parameters', DBParameterGroupFamily: '', Description: 'DB parameters' }],
  'docdb/clusters': ['CreateDBCluster', { DBClusterIdentifier: 'my-cluster', Engine: 'docdb', MasterUsername: '', MasterUserPassword: '' }],
  'neptune/clusters': ['CreateDBCluster', { DBClusterIdentifier: 'my-cluster', Engine: 'neptune' }],
  'elasticache/serverless': ['CreateServerlessCache', { ServerlessCacheName: 'my-cache', Engine: 'valkey' }],
  'elasticache/clusters': ['CreateCacheCluster', { CacheClusterId: 'my-cache', Engine: 'redis', CacheNodeType: 'cache.t3.micro', NumCacheNodes: 1 }],
  'elasticache/replication-groups': ['CreateReplicationGroup', { ReplicationGroupId: 'my-group', ReplicationGroupDescription: 'Cache replication group', Engine: 'valkey', CacheNodeType: 'cache.t3.micro' }],
  'elbv2/load-balancers': ['CreateLoadBalancer', { Name: 'my-load-balancer', Type: 'application', Scheme: 'internal', Subnets: [] }],
  'elbv2/target-groups': ['CreateTargetGroup', { Name: 'my-targets', VpcId: '', Protocol: 'HTTP', Port: 80, TargetType: 'instance' }],
  'elb/load-balancers': ['CreateLoadBalancer', { LoadBalancerName: 'my-balancer', Scheme: 'internal', Subnets: [], Listeners: [{ Protocol: 'HTTP', LoadBalancerPort: 80, InstancePort: 80 }] }],
  'apigateway/api-keys': ['CreateApiKey', { name: 'my-api-key', enabled: false }],
  'apigateway/usage-plans': ['CreateUsagePlan', named('name', 'my-plan')],
  'eventbridge/rules': ['PutRule', { Name: '', State: 'DISABLED', ScheduleExpression: 'rate(1 hour)' }],
  'eventbridge/archives': ['CreateArchive', { ArchiveName: 'my-archive', EventSourceArn: '', RetentionDays: 7 }],
  'scheduler/schedules': ['CreateSchedule', { Name: 'my-schedule', ScheduleExpression: 'rate(1 hour)', State: 'DISABLED', FlexibleTimeWindow: { Mode: 'OFF' }, Target: { Arn: '', RoleArn: '' } }],
  'pipes/pipes': ['CreatePipe', { Name: 'my-pipe', Source: '', Target: '', RoleArn: '', DesiredState: 'STOPPED' }],
  'states/state-machines': ['CreateStateMachine', { name: 'my-state-machine', roleArn: '', definition: JSON.stringify({ StartAt: 'Done', States: { Done: { Type: 'Succeed' } } }) }],
  'glue/crawlers': ['CreateCrawler', { Name: 'my-crawler', Role: '', DatabaseName: '', Targets: { S3Targets: [{ Path: '' }] } }],
  'glue/jobs': ['CreateJob', { Name: 'my-job', Role: '', Command: { Name: 'glueetl', ScriptLocation: '' } }],
  'athena/data-sources': ['CreateDataCatalog', { Name: 'my-catalog', Type: 'GLUE', Parameters: { 'catalog-id': '' } }],
  'emr-serverless/applications': ['CreateApplication', { name: 'my-application', releaseLabel: '', type: 'SPARK' }],
  'redshift/clusters': ['CreateCluster', { ClusterIdentifier: 'my-cluster', ClusterType: 'single-node', NodeType: '', MasterUsername: '', ManageMasterPassword: true, PubliclyAccessible: false }],
  'redshift-serverless/workgroups': ['CreateWorkgroup', { workgroupName: 'my-workgroup', namespaceName: '', publiclyAccessible: false }],
  'iam/instance-profiles': ['CreateInstanceProfile', named('InstanceProfileName', 'my-profile')],
  'kms/aliases': ['CreateAlias', { AliasName: 'alias/my-key', TargetKeyId: '' }],
  'cloudwatch/alarms': ['PutMetricAlarm', { AlarmName: '', Namespace: '', MetricName: '', Statistic: 'Average', Period: 300, EvaluationPeriods: 1, ComparisonOperator: 'GreaterThanThreshold', Threshold: 1 }],
  'cloudwatch/dashboards': ['PutDashboard', { DashboardName: '', DashboardBody: '{"widgets":[]}' }],
  'cloudformation/stacks': ['CreateStack', { StackName: 'my-stack', TemplateBody: '{"Resources":{"Bucket":{"Type":"AWS::S3::Bucket"}}}' }],
  'cloudtrail/trails': ['CreateTrail', { Name: 'my-trail', S3BucketName: '' }],
  'resource-groups/groups': ['CreateGroup', { Name: 'my-group', ResourceQuery: { Type: 'TAG_FILTERS_1_0', Query: '{"ResourceTypeFilters":["AWS::AllSupported"],"TagFilters":[]}' } }],
  'servicecatalog/portfolios': ['CreatePortfolio', { DisplayName: 'My portfolio', ProviderName: '' }],
  'xray/groups': ['CreateGroup', { GroupName: 'my-group', FilterExpression: '' }],
  'codebuild/projects': ['CreateProject', { name: 'my-build', serviceRole: '', source: { type: 'NO_SOURCE', buildspec: '' }, artifacts: { type: 'NO_ARTIFACTS' }, environment: { type: 'LINUX_CONTAINER', computeType: 'BUILD_GENERAL1_SMALL', image: '' } }],
  'sagemaker/endpoints': ['CreateEndpoint', { EndpointName: 'my-endpoint', EndpointConfigName: '' }],
  'sagemaker/models': ['CreateModel', { ModelName: 'my-model', ExecutionRoleArn: '', PrimaryContainer: { Image: '' } }],
  'datasync/tasks': ['CreateTask', { SourceLocationArn: '', DestinationLocationArn: '', Name: 'my-task' }],
};

const clusterActions: ResourceAction[] = [
  ['Start cluster', 'StartDBCluster', { DBClusterIdentifier: '{id}' }],
  ['Stop cluster', 'StopDBCluster', { DBClusterIdentifier: '{id}' }],
  ['Create snapshot', 'CreateDBClusterSnapshot', { DBClusterIdentifier: '{id}', DBClusterSnapshotIdentifier: 'my-snapshot' }],
];

/** Console "Actions" menus, keyed by "service/resource". Checked by `npm run check:catalog`. */
export const RESOURCE_ACTIONS: Record<string, ResourceAction[]> = {
  'ec2/instances': [
    ['Start instance', 'StartInstances', { InstanceIds: ['{id}'] }],
    ['Stop instance', 'StopInstances', { InstanceIds: ['{id}'] }],
    ['Reboot instance', 'RebootInstances', { InstanceIds: ['{id}'] }],
    ['Create image', 'CreateImage', { InstanceId: '{id}', Name: 'my-image', NoReboot: true }],
    ['Attach volume', 'AttachVolume', { InstanceId: '{id}', VolumeId: '', Device: '' }],
    ['Terminate instance', 'TerminateInstances', { InstanceIds: ['{id}'] }],
  ],
  'ec2/volumes': [
    ['Create snapshot', 'CreateSnapshot', { VolumeId: '{id}' }],
    ['Attach volume', 'AttachVolume', { VolumeId: '{id}', InstanceId: '', Device: '' }],
  ],
  'ec2/snapshots': [['Create volume', 'CreateVolume', { SnapshotId: '{id}', AvailabilityZone: '', VolumeType: 'gp3' }]],
  'ec2/amis': [['Launch instance', 'RunInstances', { ImageId: '{id}', InstanceType: 't3.micro', MinCount: 1, MaxCount: 1 }]],
  'ec2/launch-templates': [['Create version', 'CreateLaunchTemplateVersion', { LaunchTemplateId: '{id}', LaunchTemplateData: { InstanceType: 't3.micro' } }]],
  'ec2/elastic-ips': [['Associate address', 'AssociateAddress', { AllocationId: '{id}', InstanceId: '', AllowReassociation: false }]],
  'vpc/vpcs': [
    ['Create subnet', 'CreateSubnet', { VpcId: '{id}', CidrBlock: '' }],
    ['Create route table', 'CreateRouteTable', { VpcId: '{id}' }],
    ['Create network ACL', 'CreateNetworkAcl', { VpcId: '{id}' }],
    ['Create security group', 'CreateSecurityGroup', { VpcId: '{id}', GroupName: 'my-group', Description: 'My security group' }],
  ],
  'vpc/route-tables': [
    ['Associate subnet', 'AssociateRouteTable', { RouteTableId: '{id}', SubnetId: '' }],
    ['Create route', 'CreateRoute', { RouteTableId: '{id}', DestinationCidrBlock: '', GatewayId: '' }],
  ],
  'vpc/internet-gateways': [['Attach to VPC', 'AttachInternetGateway', { InternetGatewayId: '{id}', VpcId: '' }]],
  'ec2-autoscaling/groups': [
    ['Suspend processes', 'SuspendProcesses', { AutoScalingGroupName: '{id}', ScalingProcesses: [] }],
    ['Resume processes', 'ResumeProcesses', { AutoScalingGroupName: '{id}', ScalingProcesses: [] }],
  ],
  'lambda/event-source-mappings': [
    ['Enable mapping', 'UpdateEventSourceMapping', { UUID: '{id}', Enabled: true }],
    ['Disable mapping', 'UpdateEventSourceMapping', { UUID: '{id}', Enabled: false }],
  ],
  'lightsail/instances': [
    ['Start instance', 'StartInstance', { instanceName: '{id}' }],
    ['Stop instance', 'StopInstance', { instanceName: '{id}' }],
    ['Reboot instance', 'RebootInstance', { instanceName: '{id}' }],
  ],
  'apprunner/services': [
    ['Pause service', 'PauseService', { ServiceArn: '{id}' }],
    ['Resume service', 'ResumeService', { ServiceArn: '{id}' }],
  ],
  'elasticbeanstalk/applications': [['Create environment', 'CreateEnvironment', { ApplicationName: '{id}', EnvironmentName: 'my-environment', SolutionStackName: '' }]],
  'ecr/repositories': [['Scan image', 'StartImageScan', { repositoryName: '{id}', imageId: { imageTag: '' } }]],
  'efs/file-systems': [
    ['Create access point', 'CreateAccessPoint', { FileSystemId: '{id}', RootDirectory: { Path: '/' } }],
    ['Create mount target', 'CreateMountTarget', { FileSystemId: '{id}', SubnetId: '' }],
  ],
  'fsx/file-systems': [['Create backup', 'CreateBackup', { FileSystemId: '{id}' }]],
  'dynamodb/backups': [['Restore to new table', 'RestoreTableFromBackup', { BackupArn: '{id}', TargetTableName: '' }]],
  'rds/instances': [
    ['Start', 'StartDBInstance', { DBInstanceIdentifier: '{id}' }],
    ['Stop temporarily', 'StopDBInstance', { DBInstanceIdentifier: '{id}' }],
    ['Reboot', 'RebootDBInstance', { DBInstanceIdentifier: '{id}' }],
    ['Create snapshot', 'CreateDBSnapshot', { DBInstanceIdentifier: '{id}', DBSnapshotIdentifier: 'my-snapshot' }],
  ],
  'rds/clusters': clusterActions,
  'docdb/clusters': clusterActions,
  'neptune/clusters': clusterActions,
  'rds/snapshots': [['Restore to new instance', 'RestoreDBInstanceFromDBSnapshot', { DBSnapshotIdentifier: '{id}', DBInstanceIdentifier: '', PubliclyAccessible: false }]],
  'elasticache/clusters': [['Create snapshot', 'CreateSnapshot', { CacheClusterId: '{id}', SnapshotName: 'my-snapshot' }]],
  'apigateway/rest-apis': [['Create resource', 'CreateResource', { restApiId: '{id}', parentId: '', pathPart: '' }]],
  'apigatewayv2/apis': [['Create stage', 'CreateStage', { ApiId: '{id}', StageName: 'dev', AutoDeploy: false }]],
  'kms/keys': [
    ['Enable', 'EnableKey', { KeyId: '{id}' }],
    ['Disable', 'DisableKey', { KeyId: '{id}' }],
    ['Enable key rotation', 'EnableKeyRotation', { KeyId: '{id}' }],
    ['Schedule key deletion', 'ScheduleKeyDeletion', { KeyId: '{id}', PendingWindowInDays: 7 }],
    ['Cancel key deletion', 'CancelKeyDeletion', { KeyId: '{id}' }],
    ['Create alias', 'CreateAlias', { AliasName: 'alias/my-key', TargetKeyId: '{id}' }],
  ],
  'eventbridge/rules': [
    ['Enable', 'EnableRule', { Name: '{id}' }],
    ['Disable', 'DisableRule', { Name: '{id}' }],
  ],
  'pipes/pipes': [
    ['Start pipe', 'StartPipe', { Name: '{id}' }],
    ['Stop pipe', 'StopPipe', { Name: '{id}' }],
  ],
  'emr-serverless/applications': [
    ['Start application', 'StartApplication', { applicationId: '{id}' }],
    ['Stop application', 'StopApplication', { applicationId: '{id}' }],
  ],
  'redshift/clusters': [
    ['Pause cluster', 'PauseCluster', { ClusterIdentifier: '{id}' }],
    ['Resume cluster', 'ResumeCluster', { ClusterIdentifier: '{id}' }],
    ['Reboot cluster', 'RebootCluster', { ClusterIdentifier: '{id}' }],
  ],
  'redshift-serverless/namespaces': [['Create workgroup', 'CreateWorkgroup', { namespaceName: '{id}', workgroupName: '', publiclyAccessible: false }]],
  'cloudformation/stacks': [['Detect drift', 'DetectStackDrift', { StackName: '{id}' }]],
  'cloudtrail/trails': [['Start logging', 'StartLogging', { Name: '{id}' }]],
  'appconfig/applications': [
    ['Create environment', 'CreateEnvironment', { ApplicationId: '{id}', Name: 'my-environment' }],
    ['Create configuration profile', 'CreateConfigurationProfile', { ApplicationId: '{id}', Name: 'my-profile', LocationUri: 'hosted' }],
  ],
  'amplify/apps': [['Create branch', 'CreateBranch', { appId: '{id}', branchName: '', enableAutoBuild: false }]],
  'transfer/servers': [
    ['Start server', 'StartServer', { ServerId: '{id}' }],
    ['Stop server', 'StopServer', { ServerId: '{id}' }],
  ],
  'states/state-machines': [
    ['Start execution', 'StartExecution', { stateMachineArn: '{id}', input: '{}' }],
  ],
  'kinesis/streams': [
    ['Edit shard count', 'UpdateShardCount', { StreamName: '{id}', TargetShardCount: 2, ScalingType: 'UNIFORM_SCALING' }],
    ['Edit data retention', 'IncreaseStreamRetentionPeriod', { StreamName: '{id}', RetentionPeriodHours: 48 }],
  ],
  'glue/crawlers': [
    ['Run crawler', 'StartCrawler', { Name: '{id}' }],
    ['Stop crawler', 'StopCrawler', { Name: '{id}' }],
  ],
  'glue/jobs': [['Run job', 'StartJobRun', { JobName: '{id}' }]],
  'codebuild/projects': [['Start build', 'StartBuild', { projectName: '{id}' }]],
  'codepipeline/pipelines': [['Release change', 'StartPipelineExecution', { name: '{id}' }]],
  'cognito/user-pools': [
    ['Create user', 'AdminCreateUser', { UserPoolId: '{id}', Username: 'jane', UserAttributes: [{ Name: 'email', Value: 'jane@example.com' }] }],
    ['Create app client', 'CreateUserPoolClient', { UserPoolId: '{id}', ClientName: 'my-app' }],
  ],
  'cloudwatch/alarms': [
    ['Set alarm state', 'SetAlarmState', { AlarmName: '{id}', StateValue: 'ALARM', StateReason: 'Set from console' }],
    ['Disable actions', 'DisableAlarmActions', { AlarmNames: ['{id}'] }],
    ['Enable actions', 'EnableAlarmActions', { AlarmNames: ['{id}'] }],
  ],
};
for (const svc of CATALOG) {
  for (const res of svc.resources) {
    const path = `${svc.id}/${res.id}`;
    if (CREATE_REQUESTS[path]) res.create = CREATE_REQUESTS[path];
    if (RESOURCE_ACTIONS[path]) res.actions = RESOURCE_ACTIONS[path];
  }
}

/** Fills "{id}" placeholders in an action's request template. */
export const fillAction = (template: Record<string, unknown>, id: string): Record<string, unknown> =>
  JSON.parse(JSON.stringify(template).replaceAll('{id}', () => JSON.stringify(id).slice(1, -1)));

/** An action may change parameters, but not which selected resource it affects. */
export function matchesSelection(template: Record<string, unknown>, id: string, input: Record<string, unknown>) {
  const filled = fillAction(template, id);
  return Object.keys(template).every(key => !JSON.stringify(template[key]).includes('{id}')
    || JSON.stringify(filled[key]) === JSON.stringify(input[key]));
}

/** Service whose navigation a path's first segment belongs to (including bespoke pages). */
export const serviceForSegment = (segment: string | undefined) =>
  segment ? CATALOG.find((s) => s.id === segment || s.aliases?.includes(segment)) : undefined;

export const serviceHome = (s: ServiceDef) => s.links?.[0]?.href ?? `/${s.id}/${s.resources[0]?.id ?? ''}`;

/** Reads `a.b.0.c`; `a[].b` maps over the array at `a` and flattens. */
export function getPath(value: unknown, path: string): unknown {
  if (!path) return value;
  const [head, ...rest] = path.split('.');
  const tail = rest.join('.');
  if (head.endsWith('[]')) {
    const arr = (value as Record<string, unknown> | undefined)?.[head.slice(0, -2)];
    return Array.isArray(arr) ? arr.flatMap((v) => getPath(v, tail) as unknown[]) : [];
  }
  const next = value == null ? undefined : (value as Record<string, unknown>)[head];
  return rest.length ? getPath(next, tail) : next;
}

/** Normalizes a list output into an item array. */
export function itemsOf(res: ResourceDef, output: unknown): Record<string, unknown>[] {
  const raw = getPath(output, res.items);
  const arr = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  return arr.map((v) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : { [res.key]: v }));
}

/** ECS and CodeBuild accept at most 100 identifiers in their batch describe requests. */
export async function loadResourceRows(res: ResourceDef, request: (operation: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>) {
  const items = await collectPages(input => request(res.list, input), res.input ?? {}, page => itemsOf(res, page));
  if (!res.expand) return items;
  const [operation, field, path] = res.expand;
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < items.length; i += 100) {
    const batch = items.slice(i, i + 100);
    const out = await request(operation, { [field]: batch.map(item => getPath(item, res.key)) });
    const expanded = getPath(out, path);
    rows.push(...(Array.isArray(expanded) ? expanded : batch));
  }
  return rows;
}

/** Input for an operation that takes the item id: "Field" → { Field: id }, "Field[]" → { Field: [id] }. */
export const idInput = (field: string, id: string, extra?: Record<string, unknown>) =>
  ({ ...(field.endsWith('[]') ? { [field.slice(0, -2)]: [id] } : { [field]: id }), ...extra });

const ACRONYMS: Record<string, string> = Object.fromEntries(
  ['ID', 'ARN', 'VPC', 'IP', 'URL', 'URI', 'DNS', 'DB', 'KMS', 'AMI', 'API', 'ETL', 'HSM', 'SQL', 'TTL', 'IDs', 'ARNs', 'CIDR', 'DHCP', 'NAT', 'ACL', 'SSL', 'TLS', 'HTTP', 'GraphQL', 'ASN', 'UUID', 'IAM', 'SNS', 'SQS', 'S3'].map((a) => [a.toLowerCase(), a]),
);

/** "LoadBalancerName" → "Load balancer name", "State.Code" → "State code". */
export function humanize(path: string): string {
  const words = path.replace(/\.0\b/g, '').split('.').join(' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .trim()
    .split(/\s+/);
  return words.map((w, i) => ACRONYMS[w.toLowerCase()] ?? (i === 0 ? w[0].toUpperCase() + w.slice(1) : /^[A-Z0-9]{2,}s?$/.test(w) ? w : w.toLowerCase())).join(' ');
}
