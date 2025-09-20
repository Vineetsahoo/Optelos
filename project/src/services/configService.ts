export interface AppConfig {
  api: {
    baseUrl: string;
    timeout: number;
    retryAttempts: number;
  };
  auth: {
    tokenKey: string;
    refreshTokenKey: string;
    sessionTimeout: number;
    mfaEnabled: boolean;
  };
  security: {
    csrfEnabled: boolean;
    httpsOnly: boolean;
    maxLoginAttempts: number;
    passwordPolicy: PasswordPolicy;
  };
  monitoring: {
    websocketUrl: string;
    metricsInterval: number;
    alertingEnabled: boolean;
  };
  features: {
    aiRecommendations: boolean;
    autoOptimization: boolean;
    multiCloud: boolean;
    analytics: boolean;
  };
  ui: {
    theme: 'light' | 'dark' | 'auto';
    refreshInterval: number;
    maxDashboardCards: number;
  };
}

export interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSpecialChars: boolean;
  maxAge: number; // days
  preventReuse: number; // number of previous passwords to check
}

export interface EnvironmentConfig {
  production: boolean;
  development: boolean;
  testing: boolean;
  version: string;
  buildDate: string;
  commitHash: string;
}

export class ConfigService {
  private config: AppConfig;
  private environment: EnvironmentConfig;

  constructor() {
    this.environment = this.loadEnvironmentConfig();
    this.config = this.loadAppConfig();
  }

  getConfig(): AppConfig {
    return { ...this.config };
  }

  getEnvironment(): EnvironmentConfig {
    return { ...this.environment };
  }

  getApiConfig() {
    return this.config.api;
  }

  getAuthConfig() {
    return this.config.auth;
  }

  getSecurityConfig() {
    return this.config.security;
  }

  getMonitoringConfig() {
    return this.config.monitoring;
  }

  getFeatureFlags() {
    return this.config.features;
  }

  getUIConfig() {
    return this.config.ui;
  }

  updateConfig(updates: Partial<AppConfig>): void {
    this.config = { ...this.config, ...updates };
    this.saveConfig();
  }

  isFeatureEnabled(feature: keyof AppConfig['features']): boolean {
    return this.config.features[feature];
  }

  isProduction(): boolean {
    return this.environment.production;
  }

  isDevelopment(): boolean {
    return this.environment.development;
  }

  isTesting(): boolean {
    return this.environment.testing;
  }

  private loadEnvironmentConfig(): EnvironmentConfig {
    // Use import.meta.env for Vite instead of process.env
    const nodeEnv = import.meta.env?.MODE || 'development';
    
    return {
      production: nodeEnv === 'production',
      development: nodeEnv === 'development',
      testing: nodeEnv === 'test',
      version: import.meta.env?.VITE_APP_VERSION || '1.0.0',
      buildDate: import.meta.env?.VITE_BUILD_DATE || new Date().toISOString(),
      commitHash: import.meta.env?.VITE_COMMIT_HASH || 'dev-build'
    };
  }

  private loadAppConfig(): AppConfig {
    const defaultConfig: AppConfig = {
      api: {
        baseUrl: import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000/api',
        timeout: parseInt(import.meta.env?.VITE_API_TIMEOUT || '30000'),
        retryAttempts: parseInt(import.meta.env?.VITE_API_RETRY_ATTEMPTS || '3')
      },
      auth: {
        tokenKey: 'auth_token',
        refreshTokenKey: 'refresh_token',
        sessionTimeout: parseInt(import.meta.env?.VITE_SESSION_TIMEOUT || '86400000'), // 24 hours
        mfaEnabled: import.meta.env?.VITE_MFA_ENABLED === 'true'
      },
      security: {
        csrfEnabled: import.meta.env?.VITE_CSRF_ENABLED !== 'false',
        httpsOnly: import.meta.env?.VITE_HTTPS_ONLY === 'true',
        maxLoginAttempts: parseInt(import.meta.env?.VITE_MAX_LOGIN_ATTEMPTS || '5'),
        passwordPolicy: {
          minLength: parseInt(import.meta.env?.VITE_PASSWORD_MIN_LENGTH || '8'),
          requireUppercase: import.meta.env?.VITE_PASSWORD_REQUIRE_UPPERCASE !== 'false',
          requireLowercase: import.meta.env?.VITE_PASSWORD_REQUIRE_LOWERCASE !== 'false',
          requireNumbers: import.meta.env?.VITE_PASSWORD_REQUIRE_NUMBERS !== 'false',
          requireSpecialChars: import.meta.env?.VITE_PASSWORD_REQUIRE_SPECIAL !== 'false',
          maxAge: parseInt(import.meta.env?.VITE_PASSWORD_MAX_AGE || '90'),
          preventReuse: parseInt(import.meta.env?.VITE_PASSWORD_PREVENT_REUSE || '5')
        }
      },
      monitoring: {
        websocketUrl: import.meta.env?.VITE_WEBSOCKET_URL || 'ws://localhost:8000/ws',
        metricsInterval: parseInt(import.meta.env?.VITE_METRICS_INTERVAL || '30000'),
        alertingEnabled: import.meta.env?.VITE_ALERTING_ENABLED !== 'false'
      },
      features: {
        aiRecommendations: import.meta.env?.VITE_AI_ENABLED !== 'false',
        autoOptimization: import.meta.env?.VITE_AUTO_OPTIMIZATION_ENABLED === 'true',
        multiCloud: import.meta.env?.VITE_MULTI_CLOUD_ENABLED !== 'false',
        analytics: import.meta.env?.VITE_ANALYTICS_ENABLED !== 'false'
      },
      ui: {
        theme: (import.meta.env?.VITE_DEFAULT_THEME as 'light' | 'dark' | 'auto') || 'auto',
        refreshInterval: parseInt(import.meta.env?.VITE_UI_REFRESH_INTERVAL || '60000'),
        maxDashboardCards: parseInt(import.meta.env?.VITE_MAX_DASHBOARD_CARDS || '12')
      }
    };

    // Load from localStorage if available (user overrides)
    const storedConfig = localStorage.getItem('app_config');
    if (storedConfig) {
      try {
        const parsed = JSON.parse(storedConfig);
        return { ...defaultConfig, ...parsed };
      } catch (error) {
        console.warn('Failed to parse stored config, using defaults', error);
      }
    }

    return defaultConfig;
  }

  private saveConfig(): void {
    try {
      localStorage.setItem('app_config', JSON.stringify(this.config));
    } catch (error) {
      console.warn('Failed to save config to localStorage', error);
    }
  }
}

// Compliance frameworks and standards
export interface ComplianceFramework {
  name: string;
  version: string;
  requirements: ComplianceRequirement[];
  enabled: boolean;
}

export interface ComplianceRequirement {
  id: string;
  title: string;
  description: string;
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  controls: string[];
  assessmentCriteria: string[];
}

export class ComplianceService {
  private frameworks: Map<string, ComplianceFramework> = new Map();

  constructor() {
    this.initializeFrameworks();
  }

  getFrameworks(): ComplianceFramework[] {
    return Array.from(this.frameworks.values());
  }

  getFramework(name: string): ComplianceFramework | undefined {
    return this.frameworks.get(name);
  }

  enableFramework(name: string): boolean {
    const framework = this.frameworks.get(name);
    if (framework) {
      framework.enabled = true;
      return true;
    }
    return false;
  }

  disableFramework(name: string): boolean {
    const framework = this.frameworks.get(name);
    if (framework) {
      framework.enabled = false;
      return true;
    }
    return false;
  }

  assessCompliance(data: any): ComplianceAssessment {
    const results: ComplianceResult[] = [];
    
    for (const framework of this.frameworks.values()) {
      if (!framework.enabled) continue;

      const frameworkResult = this.assessFramework(framework, data);
      results.push(frameworkResult);
    }

    const totalRequirements = results.reduce((sum, r) => sum + r.totalRequirements, 0);
    const passedRequirements = results.reduce((sum, r) => sum + r.passedRequirements, 0);
    const overallScore = totalRequirements > 0 ? (passedRequirements / totalRequirements) * 100 : 0;

    return {
      overallScore,
      results,
      timestamp: new Date(),
      recommendations: this.generateRecommendations(results)
    };
  }

  private initializeFrameworks(): void {
    // SOC 2 Type II
    this.frameworks.set('SOC2', {
      name: 'SOC 2 Type II',
      version: '2017',
      enabled: true,
      requirements: [
        {
          id: 'SOC2-CC6.1',
          title: 'Logical and Physical Access Controls',
          description: 'Access controls are implemented to restrict access to data and systems',
          category: 'Access Control',
          severity: 'high',
          controls: ['MFA', 'RBAC', 'Access Review'],
          assessmentCriteria: ['MFA enabled for all users', 'Role-based permissions', 'Regular access reviews']
        },
        {
          id: 'SOC2-CC6.2',
          title: 'Authentication and Authorization',
          description: 'Users are authenticated and authorized before accessing systems',
          category: 'Identity Management',
          severity: 'critical',
          controls: ['Strong Authentication', 'Authorization Matrix'],
          assessmentCriteria: ['Strong password policy', 'Session management', 'Least privilege access']
        }
      ]
    });

    // ISO 27001
    this.frameworks.set('ISO27001', {
      name: 'ISO 27001',
      version: '2013',
      enabled: true,
      requirements: [
        {
          id: 'ISO27001-A.9.1.1',
          title: 'Access Control Policy',
          description: 'Access control policy shall be established, documented and reviewed',
          category: 'Access Control',
          severity: 'high',
          controls: ['Access Policy', 'Documentation', 'Review Process'],
          assessmentCriteria: ['Documented access control policy', 'Regular policy reviews', 'Management approval']
        },
        {
          id: 'ISO27001-A.12.6.1',
          title: 'Management of Technical Vulnerabilities',
          description: 'Information about technical vulnerabilities shall be obtained',
          category: 'Vulnerability Management',
          severity: 'medium',
          controls: ['Vulnerability Scanning', 'Patch Management'],
          assessmentCriteria: ['Regular vulnerability assessments', 'Timely patching', 'Risk-based prioritization']
        }
      ]
    });

    // GDPR
    this.frameworks.set('GDPR', {
      name: 'GDPR',
      version: '2018',
      enabled: true,
      requirements: [
        {
          id: 'GDPR-Art32',
          title: 'Security of Processing',
          description: 'Appropriate technical and organizational measures to ensure security',
          category: 'Data Protection',
          severity: 'critical',
          controls: ['Encryption', 'Access Controls', 'Pseudonymization'],
          assessmentCriteria: ['Data encryption at rest and in transit', 'Access logging', 'Data minimization']
        },
        {
          id: 'GDPR-Art25',
          title: 'Data Protection by Design',
          description: 'Privacy by design and by default',
          category: 'Privacy Engineering',
          severity: 'high',
          controls: ['Privacy Controls', 'Default Settings'],
          assessmentCriteria: ['Privacy impact assessments', 'Default privacy settings', 'Data protection measures']
        }
      ]
    });
  }

  private assessFramework(framework: ComplianceFramework, data: any): ComplianceResult {
    const requirementResults: RequirementResult[] = [];
    
    for (const requirement of framework.requirements) {
      const passed = this.assessRequirement(requirement, data);
      requirementResults.push({
        requirementId: requirement.id,
        title: requirement.title,
        passed,
        score: passed ? 100 : 0,
        findings: passed ? [] : ['Requirement not met based on current configuration'],
        severity: requirement.severity
      });
    }

    const totalRequirements = requirementResults.length;
    const passedRequirements = requirementResults.filter(r => r.passed).length;
    const score = totalRequirements > 0 ? (passedRequirements / totalRequirements) * 100 : 0;

    return {
      frameworkName: framework.name,
      version: framework.version,
      score,
      totalRequirements,
      passedRequirements,
      failedRequirements: totalRequirements - passedRequirements,
      requirementResults
    };
  }

  private assessRequirement(requirement: ComplianceRequirement, data: any): boolean {
    // Mock assessment logic - In production, would have specific checks
    switch (requirement.id) {
      case 'SOC2-CC6.1':
      case 'SOC2-CC6.2':
        return data.mfaEnabled && data.rbacEnabled;
      case 'ISO27001-A.9.1.1':
        return data.accessPolicyDocumented;
      case 'ISO27001-A.12.6.1':
        return data.vulnerabilityScanning;
      case 'GDPR-Art32':
        return data.encryptionEnabled && data.accessLogging;
      case 'GDPR-Art25':
        return data.privacyByDesign;
      default:
        return Math.random() > 0.3; // Mock randomized compliance
    }
  }

  private generateRecommendations(results: ComplianceResult[]): string[] {
    const recommendations: string[] = [];

    for (const result of results) {
      if (result.score < 80) {
        recommendations.push(`Improve ${result.frameworkName} compliance (current score: ${result.score.toFixed(1)}%)`);
      }

      for (const reqResult of result.requirementResults) {
        if (!reqResult.passed && reqResult.severity === 'critical') {
          recommendations.push(`Address critical requirement: ${reqResult.title}`);
        }
      }
    }

    return recommendations;
  }
}

export interface ComplianceAssessment {
  overallScore: number;
  results: ComplianceResult[];
  timestamp: Date;
  recommendations: string[];
}

export interface ComplianceResult {
  frameworkName: string;
  version: string;
  score: number;
  totalRequirements: number;
  passedRequirements: number;
  failedRequirements: number;
  requirementResults: RequirementResult[];
}

export interface RequirementResult {
  requirementId: string;
  title: string;
  passed: boolean;
  score: number;
  findings: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

// Encryption and data protection utilities
export class EncryptionService {
  private readonly algorithm = 'AES-GCM';
  private key: CryptoKey | null = null;

  async initialize(): Promise<void> {
    this.key = await this.generateKey();
  }

  async encrypt(data: string): Promise<{ encrypted: string; iv: string }> {
    if (!this.key) {
      throw new Error('Encryption service not initialized');
    }

    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const encrypted = await crypto.subtle.encrypt(
      { name: this.algorithm, iv },
      this.key,
      dataBuffer
    );

    return {
      encrypted: this.arrayBufferToBase64(encrypted),
      iv: this.arrayBufferToBase64(iv.buffer)
    };
  }

  async decrypt(encryptedData: string, iv: string): Promise<string> {
    if (!this.key) {
      throw new Error('Encryption service not initialized');
    }

    const encryptedBuffer = this.base64ToArrayBuffer(encryptedData);
    const ivBuffer = this.base64ToArrayBuffer(iv);

    const decrypted = await crypto.subtle.decrypt(
      { name: this.algorithm, iv: ivBuffer },
      this.key,
      encryptedBuffer
    );

    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  }

  private async generateKey(): Promise<CryptoKey> {
    return crypto.subtle.generateKey(
      { name: this.algorithm, length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('');
    return btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
}

// Create service instances
export const configService = new ConfigService();
export const complianceService = new ComplianceService();
export const encryptionService = new EncryptionService();

// Initialize encryption service
encryptionService.initialize().catch(console.error);