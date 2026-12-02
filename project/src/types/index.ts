// Cloud Provider Types
export type CloudProvider = 'aws' | 'azure' | 'gcp' | 'digitalocean';

export interface CloudCredentials {
  provider: CloudProvider;
  accessKey?: string;
  secretKey?: string;
  subscriptionId?: string;
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
  projectId?: string;
  region: string;
  isActive: boolean;
}

export interface CloudResource {
  id: string;
  name: string;
  type: ResourceType;
  provider: CloudProvider;
  region: string;
  size: string;
  cost: number;
  utilization: number;
  status: ResourceStatus;
  tags: string[];
  createdAt: Date;
  lastModified: Date;
  metadata: Record<string, unknown>;
}

export type ResourceType = 
  | 'ec2_instance'
  | 'rds_instance'
  | 'ebs_volume'
  | 'load_balancer'
  | 'lambda_function'
  | 'azure_vm'
  | 'azure_sql'
  | 'azure_storage'
  | 'gcp_compute'
  | 'gcp_storage'
  | 'gcp_sql';

export type ResourceStatus = 'running' | 'stopped' | 'pending' | 'terminated' | 'available' | 'error';

// AI Recommendation Types
export interface AIRecommendation {
  id: string;
  title: string;
  description: string;
  impact: number; // Monthly savings in USD
  confidence: number; // Percentage 0-100
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: 'compute' | 'storage' | 'database' | 'network' | 'automation';
  resourceIds: string[];
  reasoning: string;
  risks: string[];
  estimatedTimeHours: number;
  playbookTemplate: string;
  aiGeneratedPlaybook?: string;
  createdAt: Date;
  status: 'pending' | 'approved' | 'rejected' | 'applied' | 'failed';
}

// Ansible Playbook Types
export interface AnsiblePlaybook {
  id: string;
  name: string;
  description: string;
  version: string;
  category: string;
  riskLevel: 'low' | 'medium' | 'high';
  tasks: PlaybookTask[];
  variables: Record<string, unknown>;
  executionHistory: PlaybookExecution[];
  createdAt: Date;
  lastModified: Date;
  averageSavings: number;
  successRate: number;
  totalExecutions: number;
}

export interface PlaybookTask {
  id: string;
  name: string;
  module: string;
  parameters: Record<string, unknown>;
  conditions?: string[];
  retries?: number;
  timeout?: number;
}

export interface PlaybookExecution {
  id: string;
  playbookId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt?: Date;
  completedAt?: Date;
  duration?: number;
  resourcesAffected: string[];
  actualSavings?: number;
  logs: ExecutionLog[];
  error?: string;
  triggeredBy: 'user' | 'ai' | 'schedule';
  approvedBy?: string;
}

export interface ExecutionLog {
  timestamp: Date;
  level: 'info' | 'warning' | 'error';
  message: string;
  taskId?: string;
  resourceId?: string;
}

// Monitoring and Analytics Types
export interface CostMetric {
  timestamp: Date;
  provider: CloudProvider;
  service: string;
  cost: number;
  utilization: number;
  resourceCount: number;
}

export interface Alert {
  id: string;
  type: 'cost_spike' | 'underutilization' | 'new_recommendation' | 'execution_failed' | 'security';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  resourceId?: string;
  recommendationId?: string;
  executionId?: string;
  createdAt: Date;
  acknowledgedAt?: Date;
  resolvedAt?: Date;
  metadata: Record<string, unknown>;
}

export interface Forecast {
  period: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  provider: CloudProvider;
  currentCost: number;
  projectedCost: number;
  projectedSavings: number;
  confidence: number;
  factors: string[];
  generatedAt: Date;
}

// User and Security Types
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  permissions: Permission[];
  createdAt: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

export type UserRole = 'admin' | 'manager' | 'analyst' | 'viewer';

export type Permission = 
  | 'view_dashboard'
  | 'view_inventory'
  | 'view_recommendations'
  | 'approve_optimizations'
  | 'execute_playbooks'
  | 'manage_settings'
  | 'manage_users'
  | 'view_audit_logs';

export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  resourceId?: string;
  timestamp: Date;
  ipAddress: string;
  userAgent: string;
  outcome: 'success' | 'failure';
  details: Record<string, unknown>;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

// WebSocket Event Types
export interface WebSocketEvent {
  type: 'cost_update' | 'recommendation_generated' | 'execution_started' | 'execution_completed' | 'alert_created';
  payload: unknown;
  timestamp: Date;
}

// Configuration Types
export interface AppConfig {
  api: {
    baseUrl: string;
    timeout: number;
  };
  websocket: {
    url: string;
    reconnectInterval: number;
  };
  ai: {
    provider: 'openai' | 'huggingface' | 'anthropic';
    model: string;
    maxTokens: number;
  };
  monitoring: {
    syncInterval: number;
    alertThresholds: {
      costSpike: number;
      lowUtilization: number;
    };
  };
}