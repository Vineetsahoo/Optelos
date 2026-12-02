import { CloudResource, CostMetric, AIRecommendation } from '../types';

// Cost calculation utilities
export const costUtils = {
  formatCurrency: (amount: number, currency = 'USD'): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  },

  calculateMonthlyCost: (dailyCost: number): number => {
    return dailyCost * 30.44; // Average days per month
  },

  calculateYearlyCost: (monthlyCost: number): number => {
    return monthlyCost * 12;
  },

  calculateSavingsPercentage: (originalCost: number, optimizedCost: number): number => {
    if (originalCost === 0) return 0;
    return ((originalCost - optimizedCost) / originalCost) * 100;
  },

  getTotalCostByProvider: (resources: CloudResource[]): Record<string, number> => {
    return resources.reduce((acc, resource) => {
      acc[resource.provider] = (acc[resource.provider] || 0) + resource.cost;
      return acc;
    }, {} as Record<string, number>);
  },

  getCostTrend: (metrics: CostMetric[], days: number = 30): 'up' | 'down' | 'stable' => {
    if (metrics.length < 2) return 'stable';
    
    const recent = metrics.slice(0, Math.min(days, metrics.length));
    const older = metrics.slice(-Math.min(days, metrics.length));
    
    const recentAvg = recent.reduce((sum, m) => sum + m.cost, 0) / recent.length;
    const olderAvg = older.reduce((sum, m) => sum + m.cost, 0) / older.length;
    
    const difference = ((recentAvg - olderAvg) / olderAvg) * 100;
    
    if (difference > 5) return 'up';
    if (difference < -5) return 'down';
    return 'stable';
  }
};

// Resource optimization utilities
export const optimizationUtils = {
  calculateOptimizationScore: (resources: CloudResource[]): number => {
    if (resources.length === 0) return 100;

    let totalScore = 0;
    let totalWeight = 0;

    resources.forEach(resource => {
      const weight = resource.cost;
      let score = 100;

      // Penalize low utilization
      if (resource.utilization < 30) {
        score -= (30 - resource.utilization) * 2;
      }

      // Penalize unused resources
      if (resource.status === 'available' && resource.type.includes('volume')) {
        score -= 50;
      }

      // Bonus for optimal utilization (70-85%)
      if (resource.utilization >= 70 && resource.utilization <= 85) {
        score += 10;
      }

      totalScore += score * weight;
      totalWeight += weight;
    });

    return Math.max(0, Math.min(100, Math.round(totalScore / totalWeight)));
  },

  identifyUnderutilizedResources: (resources: CloudResource[], threshold = 30): CloudResource[] => {
    return resources.filter(resource => 
      resource.utilization < threshold && 
      resource.status === 'running' &&
      resource.cost > 50 // Only consider resources with significant cost
    );
  },

  identifyUnusedResources: (resources: CloudResource[]): CloudResource[] => {
    return resources.filter(resource =>
      resource.status === 'available' || 
      (resource.utilization === 0 && resource.status !== 'stopped')
    );
  },

  estimateSavingsOpportunity: (resources: CloudResource[]): number => {
    const underutilized = optimizationUtils.identifyUnderutilizedResources(resources);
    const unused = optimizationUtils.identifyUnusedResources(resources);

    const underutilizedSavings = underutilized.reduce((sum, r) => 
      sum + (r.cost * 0.4), 0 // Assume 40% savings from rightsizing
    );

    const unusedSavings = unused.reduce((sum, r) => sum + r.cost, 0);

    return underutilizedSavings + unusedSavings;
  },

  prioritizeRecommendations: (recommendations: AIRecommendation[]): AIRecommendation[] => {
    return recommendations.sort((a, b) => {
      // First sort by priority
      const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
      const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
      if (priorityDiff !== 0) return priorityDiff;

      // Then by impact
      const impactDiff = b.impact - a.impact;
      if (impactDiff !== 0) return impactDiff;

      // Finally by confidence
      return b.confidence - a.confidence;
    });
  }
};

// Date and time utilities
export const dateUtils = {
  formatDate: (date: Date, format: 'short' | 'long' | 'relative' = 'short'): string => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (format === 'relative') {
      const seconds = Math.floor(diff / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (seconds < 60) return `${seconds} seconds ago`;
      if (minutes < 60) return `${minutes} minutes ago`;
      if (hours < 24) return `${hours} hours ago`;
      if (days < 30) return `${days} days ago`;
      return date.toLocaleDateString();
    }

    if (format === 'long') {
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }

    return date.toLocaleDateString();
  },

  getTimeRangeFilter: (range: '7d' | '30d' | '90d' | '1y'): Date => {
    const now = new Date();
    const daysMap = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
    const days = daysMap[range];
    return new Date(now.getTime() - (days * 24 * 60 * 60 * 1000));
  },

  isWithinTimeRange: (date: Date, range: '7d' | '30d' | '90d' | '1y'): boolean => {
    const cutoff = dateUtils.getTimeRangeFilter(range);
    return date >= cutoff;
  }
};

// Validation utilities
export const validationUtils = {
  isValidEmail: (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  },

  isValidUrl: (url: string): boolean => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  },

  validateCloudCredentials: (provider: string, credentials: Record<string, string | undefined>): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];

    switch (provider) {
      case 'aws':
        if (!credentials.accessKey) errors.push('Access Key is required');
        if (!credentials.secretKey) errors.push('Secret Key is required');
        if (!credentials.region) errors.push('Region is required');
        break;
      
      case 'azure':
        if (!credentials.subscriptionId) errors.push('Subscription ID is required');
        if (!credentials.tenantId) errors.push('Tenant ID is required');
        if (!credentials.clientId) errors.push('Client ID is required');
        if (!credentials.clientSecret) errors.push('Client Secret is required');
        break;
      
      case 'gcp':
        if (!credentials.projectId) errors.push('Project ID is required');
        if (!credentials.keyFile && !credentials.keyData) {
          errors.push('Service Account Key is required');
        }
        break;
    }

    return { valid: errors.length === 0, errors };
  }
};

// Data transformation utilities
export const dataUtils = {
  groupBy: <T>(array: T[], key: keyof T): Record<string, T[]> => {
    return array.reduce((groups, item) => {
      const groupKey = String(item[key]);
      groups[groupKey] = groups[groupKey] || [];
      groups[groupKey].push(item);
      return groups;
    }, {} as Record<string, T[]>);
  },

  sortBy: <T>(array: T[], key: keyof T, direction: 'asc' | 'desc' = 'asc'): T[] => {
    return [...array].sort((a, b) => {
      const aVal = a[key];
      const bVal = b[key];
      
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return direction === 'asc' ? aVal - bVal : bVal - aVal;
      }
      
      const aStr = String(aVal);
      const bStr = String(bVal);
      
      if (direction === 'asc') {
        return aStr.localeCompare(bStr);
      } else {
        return bStr.localeCompare(aStr);
      }
    });
  },

  filterBy: <T>(array: T[], filters: Partial<Record<keyof T, unknown>>): T[] => {
    return array.filter(item => {
      return Object.entries(filters).every(([key, value]) => {
        if (value === null || value === undefined || value === '') return true;
        return item[key as keyof T] === value;
      });
    });
  },

  paginate: <T>(array: T[], page: number, pageSize: number): { items: T[]; total: number; hasNext: boolean; hasPrevious: boolean } => {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const items = array.slice(start, end);
    
    return {
      items,
      total: array.length,
      hasNext: end < array.length,
      hasPrevious: page > 1
    };
  }
};

// Chart data utilities
export const chartUtils = {
  generateCostTrendData: (metrics: CostMetric[], days: number = 30): Array<{ date: string; cost: number }> => {
    const sortedMetrics = metrics
      .filter(m => dateUtils.isWithinTimeRange(m.timestamp, `${days}d` as '7d' | '30d' | '90d' | '1y'))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    const groupedByDate = dataUtils.groupBy(sortedMetrics, 'timestamp');
    
    return Object.entries(groupedByDate).map(([date, dayMetrics]) => ({
      date: new Date(date).toLocaleDateString(),
      cost: dayMetrics.reduce((sum, m) => sum + m.cost, 0)
    }));
  },

  generateProviderCostData: (resources: CloudResource[]): Array<{ provider: string; cost: number; percentage: number }> => {
    const costByProvider = costUtils.getTotalCostByProvider(resources);
    const totalCost = Object.values(costByProvider).reduce((sum, cost) => sum + cost, 0);
    
    return Object.entries(costByProvider).map(([provider, cost]) => ({
      provider: provider.toUpperCase(),
      cost,
      percentage: Math.round((cost / totalCost) * 100)
    }));
  },

  generateUtilizationDistribution: (resources: CloudResource[]): Array<{ range: string; count: number }> => {
    const ranges = [
      { range: '0-20%', min: 0, max: 20 },
      { range: '21-40%', min: 21, max: 40 },
      { range: '41-60%', min: 41, max: 60 },
      { range: '61-80%', min: 61, max: 80 },
      { range: '81-100%', min: 81, max: 100 }
    ];

    return ranges.map(({ range, min, max }) => ({
      range,
      count: resources.filter(r => r.utilization >= min && r.utilization <= max).length
    }));
  }
};

// Local storage utilities
export const storageUtils = {
  set: (key: string, value: unknown): void => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn('Failed to save to localStorage:', error);
    }
  },

  get: <T>(key: string, defaultValue?: T): T | undefined => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : defaultValue;
    } catch (error) {
      console.warn('Failed to read from localStorage:', error);
      return defaultValue;
    }
  },

  remove: (key: string): void => {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn('Failed to remove from localStorage:', error);
    }
  },

  clear: (): void => {
    try {
      localStorage.clear();
    } catch (error) {
      console.warn('Failed to clear localStorage:', error);
    }
  }
};

// API utilities
export const apiUtils = {
  buildQueryString: (params: Record<string, unknown>): string => {
    const filtered = Object.entries(params).filter(([, value]) => 
      value !== null && value !== undefined && value !== ''
    );
    
    if (filtered.length === 0) return '';
    
    const queryString = filtered
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    
    return `?${queryString}`;
  },

  handleApiError: (err: unknown): string => {
    const error = err as { response?: { data?: { message?: string }; status?: number; statusText?: string }; request?: unknown; message?: string };
    if (error.response) {
      // Server responded with error status
      return error.response.data?.message || `Error ${error.response.status}: ${error.response.statusText}`;
    } else if (error.request) {
      // Request was made but no response received
      return 'Network error: Unable to connect to server';
    } else {
      // Something else happened
      return error.message || 'An unexpected error occurred';
    }
  },

  retry: async <T>(
    fn: () => Promise<T>,
    maxAttempts: number = 3,
    delay: number = 1000
  ): Promise<T> => {
    let lastError: unknown;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        
        if (attempt === maxAttempts) {
          throw error;
        }
        
        await new Promise(resolve => setTimeout(resolve, delay * attempt));
      }
    }
    
    throw lastError;
  }
};