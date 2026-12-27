// What the API sends, field for field (snake_case, dates as ISO strings). backend/test_contract.py reads this file and
// compares it with real responses, so keep one field per line and give nested objects their own interface.
import type { Permission, UserRole } from '../types';

export interface BackendUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  permissions: Permission[];
  created_at: string;
  last_login_at: string | null;
  is_active: boolean;
}

export interface LoginResult {
  access_token: string;
  token_type: string;
  user: BackendUser;
}

export interface Resource {
  id: string;
  name: string;
  type: string;
  provider: string;
  region: string;
  size: string;
  cost: number;
  utilization: number;
  status: string;
  tags: string[];
  created_at: string;
  last_modified: string;
  metadata: Record<string, unknown>;
}

export interface SyncResult {
  message: string;
  provider: string | null;
  resources_added: number;
}

export interface Evidence {
  metric: string;
  value: string;
  rule: string;
  window: string;
  price_source: string;
  monthly_before: number;
  monthly_after: number;
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  impact: number;
  confidence: number;
  priority: string;
  category: string;
  resource_ids: string[];
  reasoning: string;
  risks: string[];
  estimated_time_hours: number;
  playbook_template: string;
  created_at: string;
  status: string;
  evidence: Evidence | null;
}

export interface GenerateResult {
  message: string;
  count: number;
  added: number;
  updated: number;
  removed: number;
}

export interface DryRunStep {
  resource: string;
  resource_id: string;
  action: string;
  from: string;
  to: string;
}

export interface DryRun {
  id: string;
  recommendation_id: string;
  steps: DryRunStep[];
  playbook: string;
  lint: string[];
  contacts_cloud: boolean;
  expires_at: string;
}

export interface ApplyResult {
  message: string;
  execution_id: string;
}

export interface Execution {
  id: string;
  playbook_id: string;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  duration: number | null;
  resources_affected: string[];
  actual_savings: number | null;
  triggered_by: string;
  approved_by: string | null;
  error: string | null;
}

export interface Alert {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  resource_id: string | null;
  created_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  metadata: Record<string, unknown>;
}

export interface Message {
  message: string;
}

export interface ProviderSummary {
  count: number;
  cost: number;
  utilization: number;
}

export interface Overview {
  total_monthly_cost: number;
  total_resources: number;
  pending_recommendations: number;
  running_executions: number;
  potential_monthly_savings: number;
  optimization_score: number;
  provider_breakdown: Record<string, ProviderSummary>;
  recent_alerts: number;
}

export interface CostMetric {
  timestamp: string;
  provider: string;
  service: string;
  cost: number;
  utilization: number;
  resource_count: number;
}

export interface CostShare {
  provider: string;
  service: string;
  cost: number;
  percentage: number;
}

export interface CategorySavings {
  category: string;
  savings: number;
  count: number;
}

export interface OptimizationImpact {
  total_savings: number;
  monthly_savings: number;
  optimizations_completed: number;
  optimizations_pending: number;
  success_rate: number;
  top_categories: CategorySavings[];
}

export interface ForecastPoint {
  month: number;
  projected_savings: number;
  confidence: number;
}

export interface Playbook {
  id: string;
  name: string;
  description: string;
  content: string;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface Providers {
  connected_providers: string[];
  available_providers: string[];
}

export interface ProviderStatus {
  message: string;
  status: string;
}

export interface NotificationPrefs {
  cost_alerts: boolean;
  recommendations: boolean;
  security_alerts: boolean;
}
