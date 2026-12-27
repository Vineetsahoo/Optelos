import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { COOKIE_MODE, session } from './session';
import type { AuditEvent } from '../utils/auditText';
import type { OptimizerSummary, SyncSummary } from '../utils/awsText';
import type {
  Alert, ApplyResult, BackendUser, CostMetric, CostShare, DryRun, Execution, ForecastPoint, GenerateResult, LoginResult,
  Message, NotificationPrefs, OptimizationImpact, Overview, Playbook, ProviderStatus, Providers, Recommendation, Resource,
  SyncResult,
} from './apiTypes';

export interface AwsConnection {
  role_arn: string | null;
  external_id: string;
  status: 'pending' | 'connected' | 'failed';
  account_id: string | null;
  last_checked_at: string | null;
  error: string | null;
  sync_regions: string[] | null;
  last_sync_at: string | null;
  last_sync_status: 'ok' | 'failed' | null;
  last_sync_error: string | null;
  last_sync_summary: (SyncSummary & { scheduled: boolean; compute_optimizer?: OptimizerSummary }) | null;
}
export interface AwsConnectionView { connection: AwsConnection | null; server_configured: boolean; template: string | null }
export interface AwsCost { period_start: string; period_end: string; total: number; currency: string; by_service: { service: string; amount: number }[]; fetched_at: string }
export type AwsSyncResult = SyncSummary & { regions: string[]; compute_optimizer?: OptimizerSummary };

export class ApiService {
  private api: AxiosInstance;

  constructor(baseUrl: string = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api') {
    this.api = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      withCredentials: COOKIE_MODE, // send the session cookie
      headers: {
        'Content-Type': 'application/json',
        'X-Optelos-Client': 'web', // the server wants this on cookie writes; a cross-site form cannot set it
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      (config) => {
        const token = session.token();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for error handling
    this.api.interceptors.response.use(
      (response) => {
        // A proxy or a wrong server can answer 200 with an HTML page; every endpoint here returns JSON, so treat text as a failure
        if (typeof response.data === 'string') return Promise.reject(new Error('The server sent an unexpected response'));
        return response;
      },
      (error) => {
        console.error('API Error:', error.response?.data || error.message);
        
        // A failed login is a wrong password, not an expired session: let the login form show it
        if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
          // Idle or absolute timeout, or signed out elsewhere: go back to sign-in and say why
          session.end('expired');
          window.location.href = '/';
        }
        
        return Promise.reject(error);
      }
    );
  }

  // Generic HTTP methods
  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.get(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.post(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.put(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.delete(url, config);
    return response.data;
  }

  // Specific API methods
  async getResources(provider?: string, status?: string) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    if (status) params.append('status', status);
    
    return this.get<Resource[]>(`/resources?${params.toString()}`);
  }

  async syncResources(provider?: string) {
    return this.post<SyncResult>('/resources/sync', undefined, { params: { provider } });
  }

  async getRecommendations(priority?: string, category?: string) {
    const params = new URLSearchParams();
    if (priority) params.append('priority', priority);
    if (category) params.append('category', category);
    
    return this.get<Recommendation[]>(`/recommendations?${params.toString()}`);
  }

  async generateRecommendations() {
    return this.post<GenerateResult>('/recommendations/generate');
  }

  async dryRunRecommendation(recommendationId: string) {
    return this.post<DryRun>(`/recommendations/${recommendationId}/dry-run`);
  }

  async applyRecommendation(recommendationId: string, dryRunId: string) {
    return this.post<ApplyResult>(`/recommendations/${recommendationId}/apply`, { dry_run_id: dryRunId });
  }

  async getExecutions(status?: string) {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    
    return this.get<Execution[]>(`/executions?${params.toString()}`);
  }

  async getExecution(executionId: string) {
    return this.get<Execution>(`/executions/${executionId}`);
  }

  async getAlerts(severity?: string, resolved?: boolean) {
    const params = new URLSearchParams();
    if (severity) params.append('severity', severity);
    if (resolved !== undefined) params.append('resolved', resolved.toString());
    
    return this.get<Alert[]>(`/alerts?${params.toString()}`);
  }

  async acknowledgeAlert(alertId: string) {
    return this.post<Message>(`/alerts/${alertId}/acknowledge`);
  }

  async resolveAlert(alertId: string) {
    return this.post<Message>(`/alerts/${alertId}/resolve`);
  }

  async getCostMetrics(provider?: string, days: number = 30) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    params.append('days', days.toString());
    
    return this.get<CostMetric[]>(`/analytics/cost-metrics?${params.toString()}`);
  }

  async getCostBreakdown(provider?: string) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    
    return this.get<CostShare[]>(`/analytics/cost-breakdown?${params.toString()}`);
  }

  async getOptimizationImpact() {
    return this.get<OptimizationImpact>('/analytics/optimization-impact');
  }

  async getSavingsForecast(months: number = 12) {
    return this.get<ForecastPoint[]>(`/analytics/savings-forecast?months=${months}`);
  }

  async getDashboardOverview() {
    return this.get<Overview>('/dashboard/overview');
  }

  async getPlaybooks() {
    return this.get<Playbook[]>('/playbooks');
  }

  async getPlaybook(playbookId: string) {
    return this.get<Playbook>(`/playbooks/${playbookId}`);
  }


  async getAudit(before?: string) {
    const params = new URLSearchParams({ limit: '50' });
    if (before) params.set('before', before);
    return this.get<AuditEvent[]>(`/audit?${params.toString()}`);
  }

  async getAwsConnection() {
    return this.get<AwsConnectionView>('/aws/connection');
  }

  async saveAwsConnection(roleArn?: string) {
    return this.put<AwsConnectionView>('/aws/connection', roleArn === undefined ? {} : { role_arn: roleArn });
  }

  async testAwsConnection() {
    return this.post<AwsConnectionView>('/aws/connection/test');
  }

  async deleteAwsConnection() {
    return this.delete<Message>('/aws/connection');
  }

  async syncAws(regions: string[]) {
    return this.post<AwsSyncResult>('/aws/sync', { regions });
  }

  async getAwsCosts() {
    return this.get<{ cost: AwsCost | null }>('/aws/costs');
  }

  async refreshAwsCosts() {
    return this.post<{ cost: AwsCost }>('/aws/costs/refresh');
  }

  async getProviders() {
    return this.get<Providers>('/providers');
  }

  async connectProvider(provider: string, credentials: unknown) {
    return this.post<ProviderStatus>(`/providers/${provider}/connect`, credentials);
  }

  async disconnectProvider(provider: string) {
    return this.delete<ProviderStatus>(`/providers/${provider}/disconnect`);
  }

  // Personal settings
  async updateName(userId: string, name: string) {
    return this.put<{ name: string }>(`/users/${userId}`, { name });
  }

  async getNotificationPrefs() {
    return this.get<NotificationPrefs>('/settings/notifications');
  }

  async saveNotificationPrefs(prefs: NotificationPrefs) {
    return this.put<NotificationPrefs>('/settings/notifications', prefs);
  }

  // Authentication methods
  async login(email: string, password: string) {
    return this.post<LoginResult>('/auth/login', { email, password });
  }

  async register(email: string, name: string, password: string, role: string = 'viewer') {
    return this.post<BackendUser>('/auth/register', { email, name, password, role });
  }

  async getCurrentUser() {
    return this.get<BackendUser>('/auth/me');
  }

  async logout() {
    return this.post<Message>('/auth/logout');
  }

  async logoutAll() {
    return this.post<Message>('/auth/logout-all');
  }
}

// Create a singleton instance
export const apiService = new ApiService();