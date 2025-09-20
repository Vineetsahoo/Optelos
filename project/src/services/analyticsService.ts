import { CostMetric, CloudResource, AIRecommendation, Forecast, CloudProvider } from '../types';
import { dateUtils, costUtils } from '../utils';

export interface IAnalyticsService {
  generateCostForecast(historicalData: CostMetric[], days: number): Promise<Forecast[]>;
  calculateTrendAnalysis(metrics: CostMetric[], period: 'daily' | 'weekly' | 'monthly'): Promise<TrendAnalysis>;
  generateSavingsReport(resources: CloudResource[], recommendations: AIRecommendation[]): Promise<SavingsReport>;
  calculateROI(investments: number, savings: number, timeframe: number): Promise<ROIAnalysis>;
  generateComplianceReport(resources: CloudResource[]): Promise<ComplianceReport>;
}

export interface TrendAnalysis {
  period: 'daily' | 'weekly' | 'monthly';
  dataPoints: Array<{
    date: Date;
    cost: number;
    utilization: number;
    resourceCount: number;
    trend: 'up' | 'down' | 'stable';
  }>;
  overallTrend: 'up' | 'down' | 'stable';
  growthRate: number; // Percentage
  seasonality: {
    pattern: 'weekday_weekend' | 'monthly' | 'none';
    peaks: string[];
    valleys: string[];
  };
}

export interface SavingsReport {
  totalPotentialSavings: number;
  realizedSavings: number;
  savingsByCategory: Array<{
    category: string;
    potential: number;
    realized: number;
    percentage: number;
  }>;
  savingsByProvider: Array<{
    provider: CloudProvider;
    potential: number;
    realized: number;
  }>;
  monthlyProjection: number;
  yearlyProjection: number;
  topOpportunities: Array<{
    title: string;
    impact: number;
    effort: 'low' | 'medium' | 'high';
    timeframe: string;
  }>;
}

export interface ROIAnalysis {
  investmentAmount: number;
  totalSavings: number;
  netSavings: number;
  roiPercentage: number;
  paybackPeriodMonths: number;
  breakEvenDate: Date;
  cumulativeSavings: Array<{
    month: number;
    savings: number;
    cumulative: number;
  }>;
}

export interface ComplianceReport {
  overallScore: number;
  categories: Array<{
    name: string;
    score: number;
    status: 'compliant' | 'warning' | 'non-compliant';
    issues: string[];
    recommendations: string[];
  }>;
  resourceCompliance: Array<{
    resourceId: string;
    provider: CloudProvider;
    complianceLevel: number;
    violations: string[];
  }>;
  trends: {
    improvementRate: number;
    criticalIssues: number;
    resolvedIssues: number;
  };
}

export class AnalyticsService implements IAnalyticsService {
  private readonly apiUrl: string;

  constructor(apiUrl: string = '/api/analytics') {
    this.apiUrl = apiUrl;
  }

  async generateCostForecast(historicalData: CostMetric[], days: number): Promise<Forecast[]> {
    try {
      // Advanced forecasting algorithm with trend analysis and seasonality
      const sortedData = historicalData.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      
      if (sortedData.length < 7) {
        throw new Error('Insufficient historical data for accurate forecasting');
      }

      // Calculate moving averages and trends
      const movingAverage = this.calculateMovingAverage(sortedData.map(d => d.cost), 7);
      const trend = this.calculateTrend(movingAverage);
      const seasonality = this.detectSeasonality(sortedData);

      const forecasts: Forecast[] = [];
      
      for (const provider of ['aws', 'azure', 'gcp'] as CloudProvider[]) {
        const providerData = sortedData.filter(d => d.provider === provider);
        if (providerData.length === 0) continue;

        const currentCost = providerData[providerData.length - 1]?.cost || 0;
        const projectedCost = this.projectFutureCost(providerData, days, trend, seasonality);
        const projectedSavings = Math.max(0, currentCost - projectedCost);

        forecasts.push({
          period: days <= 7 ? 'daily' : days <= 30 ? 'weekly' : days <= 90 ? 'monthly' : 'quarterly',
          provider,
          currentCost,
          projectedCost,
          projectedSavings,
          confidence: this.calculateForecastConfidence(providerData, trend),
          factors: this.identifyForecastFactors(providerData, trend, seasonality),
          generatedAt: new Date()
        });
      }

      return forecasts;
    } catch (error) {
      console.error('Error generating cost forecast:', error);
      throw error;
    }
  }

  async calculateTrendAnalysis(metrics: CostMetric[], period: 'daily' | 'weekly' | 'monthly'): Promise<TrendAnalysis> {
    const groupedData = this.groupMetricsByPeriod(metrics, period);
    const dataPoints = Object.entries(groupedData).map(([date, periodMetrics]) => {
      const totalCost = periodMetrics.reduce((sum, m) => sum + m.cost, 0);
      const avgUtilization = periodMetrics.reduce((sum, m) => sum + m.utilization, 0) / periodMetrics.length;
      const resourceCount = periodMetrics.reduce((sum, m) => sum + m.resourceCount, 0);
      
      return {
        date: new Date(date),
        cost: totalCost,
        utilization: avgUtilization,
        resourceCount,
        trend: this.determinePeriodTrend(totalCost, groupedData) as 'up' | 'down' | 'stable'
      };
    }).sort((a, b) => a.date.getTime() - b.date.getTime());

    const overallTrend = this.calculateOverallTrend(dataPoints.map(d => d.cost));
    const growthRate = this.calculateGrowthRate(dataPoints);
    const seasonality = this.analyzeSeasonality(dataPoints, period);

    return {
      period,
      dataPoints,
      overallTrend,
      growthRate,
      seasonality
    };
  }

  async generateSavingsReport(resources: CloudResource[], recommendations: AIRecommendation[]): Promise<SavingsReport> {
    const totalPotentialSavings = recommendations.reduce((sum, r) => sum + r.impact, 0);
    const realizedSavings = recommendations
      .filter(r => r.status === 'applied')
      .reduce((sum, r) => sum + r.impact, 0);

    const savingsByCategory = this.calculateSavingsByCategory(recommendations);
    const savingsByProvider = this.calculateSavingsByProvider(resources, recommendations);
    const monthlyProjection = totalPotentialSavings;
    const yearlyProjection = monthlyProjection * 12;

    const topOpportunities = recommendations
      .filter(r => r.status === 'pending')
      .sort((a, b) => b.impact - a.impact)
      .slice(0, 5)
      .map(r => ({
        title: r.title,
        impact: r.impact,
        effort: r.estimatedTimeHours <= 2 ? 'low' as const : r.estimatedTimeHours <= 8 ? 'medium' as const : 'high' as const,
        timeframe: `${r.estimatedTimeHours} hours`
      }));

    return {
      totalPotentialSavings,
      realizedSavings,
      savingsByCategory,
      savingsByProvider,
      monthlyProjection,
      yearlyProjection,
      topOpportunities
    };
  }

  async calculateROI(investments: number, savings: number, timeframeMonths: number): Promise<ROIAnalysis> {
    const monthlySavings = savings / timeframeMonths;
    const netSavings = savings - investments;
    const roiPercentage = investments > 0 ? (netSavings / investments) * 100 : 0;
    const paybackPeriodMonths = investments > 0 ? investments / monthlySavings : 0;
    const breakEvenDate = new Date();
    breakEvenDate.setMonth(breakEvenDate.getMonth() + paybackPeriodMonths);

    const cumulativeSavings = [];
    let cumulative = 0;
    
    for (let month = 1; month <= timeframeMonths; month++) {
      const monthSavings = monthlySavings - (month === 1 ? investments : 0);
      cumulative += monthSavings;
      cumulativeSavings.push({
        month,
        savings: monthSavings,
        cumulative
      });
    }

    return {
      investmentAmount: investments,
      totalSavings: savings,
      netSavings,
      roiPercentage,
      paybackPeriodMonths,
      breakEvenDate,
      cumulativeSavings
    };
  }

  async generateComplianceReport(resources: CloudResource[]): Promise<ComplianceReport> {
    const complianceCategories = [
      { name: 'Cost Optimization', weight: 0.3 },
      { name: 'Resource Tagging', weight: 0.2 },
      { name: 'Security Configuration', weight: 0.25 },
      { name: 'Backup & Recovery', weight: 0.15 },
      { name: 'Monitoring & Alerting', weight: 0.1 }
    ];

    const categories = complianceCategories.map(category => {
      const score = this.calculateCategoryCompliance(resources, category.name);
      const status = score >= 90 ? 'compliant' as const : score >= 70 ? 'warning' as const : 'non-compliant' as const;
      
      return {
        name: category.name,
        score,
        status,
        issues: this.identifyComplianceIssues(resources, category.name),
        recommendations: this.generateComplianceRecommendations(category.name, score)
      };
    });

    const overallScore = categories.reduce((sum, cat, index) => 
      sum + (cat.score * complianceCategories[index].weight), 0
    );

    const resourceCompliance = resources.map(resource => ({
      resourceId: resource.id,
      provider: resource.provider,
      complianceLevel: this.calculateResourceCompliance(resource),
      violations: this.identifyResourceViolations(resource)
    }));

    return {
      overallScore: Math.round(overallScore),
      categories,
      resourceCompliance,
      trends: {
        improvementRate: 12.5, // Mock data
        criticalIssues: categories.filter(c => c.status === 'non-compliant').length,
        resolvedIssues: 15 // Mock data
      }
    };
  }

  // Private helper methods
  private calculateMovingAverage(data: number[], window: number): number[] {
    const result = [];
    for (let i = window - 1; i < data.length; i++) {
      const sum = data.slice(i - window + 1, i + 1).reduce((a, b) => a + b, 0);
      result.push(sum / window);
    }
    return result;
  }

  private calculateTrend(data: number[]): number {
    if (data.length < 2) return 0;
    const n = data.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = data;
    
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    
    return (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  }

  private detectSeasonality(data: CostMetric[]): any {
    // Simple seasonality detection based on day of week patterns
    const dayOfWeekCosts: Record<number, number[]> = {};
    
    data.forEach(metric => {
      const dayOfWeek = metric.timestamp.getDay();
      if (!dayOfWeekCosts[dayOfWeek]) dayOfWeekCosts[dayOfWeek] = [];
      dayOfWeekCosts[dayOfWeek].push(metric.cost);
    });

    const avgByDay = Object.entries(dayOfWeekCosts).map(([day, costs]) => ({
      day: parseInt(day),
      avg: costs.reduce((sum, cost) => sum + cost, 0) / costs.length
    }));

    return {
      weekdayPattern: avgByDay,
      hasSeasonality: Math.max(...avgByDay.map(d => d.avg)) / Math.min(...avgByDay.map(d => d.avg)) > 1.2
    };
  }

  private projectFutureCost(data: CostMetric[], days: number, trend: number, seasonality: any): number {
    const lastCost = data[data.length - 1]?.cost || 0;
    const trendAdjustment = trend * days;
    const seasonalAdjustment = seasonality.hasSeasonality ? Math.random() * 0.1 - 0.05 : 0;
    
    return Math.max(0, lastCost + trendAdjustment + (lastCost * seasonalAdjustment));
  }

  private calculateForecastConfidence(data: CostMetric[], trend: number): number {
    const variance = this.calculateVariance(data.map(d => d.cost));
    const dataQuality = Math.min(100, (data.length / 30) * 100); // More data = higher confidence
    const trendStability = Math.max(0, 100 - Math.abs(trend) * 10);
    
    return Math.round((dataQuality + trendStability) / 2);
  }

  private identifyForecastFactors(data: CostMetric[], trend: number, seasonality: any): string[] {
    const factors = [];
    
    if (Math.abs(trend) > 0.1) {
      factors.push(trend > 0 ? 'Increasing cost trend' : 'Decreasing cost trend');
    }
    
    if (seasonality.hasSeasonality) {
      factors.push('Seasonal usage patterns detected');
    }
    
    if (data.length >= 30) {
      factors.push('Sufficient historical data');
    } else {
      factors.push('Limited historical data');
    }
    
    return factors;
  }

  private calculateVariance(data: number[]): number {
    const mean = data.reduce((sum, val) => sum + val, 0) / data.length;
    const squaredDiffs = data.map(val => Math.pow(val - mean, 2));
    return squaredDiffs.reduce((sum, val) => sum + val, 0) / data.length;
  }

  private groupMetricsByPeriod(metrics: CostMetric[], period: 'daily' | 'weekly' | 'monthly'): Record<string, CostMetric[]> {
    const grouped: Record<string, CostMetric[]> = {};
    
    metrics.forEach(metric => {
      let key: string;
      const date = metric.timestamp;
      
      switch (period) {
        case 'daily':
          key = date.toISOString().split('T')[0];
          break;
        case 'weekly':
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
          break;
        case 'monthly':
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          break;
      }
      
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(metric);
    });
    
    return grouped;
  }

  private determinePeriodTrend(currentCost: number, allData: Record<string, CostMetric[]>): string {
    const dates = Object.keys(allData).sort();
    if (dates.length < 2) return 'stable';
    
    const previousKey = dates[dates.length - 2];
    const previousCost = allData[previousKey]?.reduce((sum, m) => sum + m.cost, 0) || 0;
    
    const changePercent = ((currentCost - previousCost) / previousCost) * 100;
    
    if (changePercent > 5) return 'up';
    if (changePercent < -5) return 'down';
    return 'stable';
  }

  private calculateOverallTrend(costs: number[]): 'up' | 'down' | 'stable' {
    if (costs.length < 2) return 'stable';
    
    const firstHalf = costs.slice(0, Math.floor(costs.length / 2));
    const secondHalf = costs.slice(Math.floor(costs.length / 2));
    
    const firstAvg = firstHalf.reduce((sum, cost) => sum + cost, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, cost) => sum + cost, 0) / secondHalf.length;
    
    const changePercent = ((secondAvg - firstAvg) / firstAvg) * 100;
    
    if (changePercent > 10) return 'up';
    if (changePercent < -10) return 'down';
    return 'stable';
  }

  private calculateGrowthRate(dataPoints: any[]): number {
    if (dataPoints.length < 2) return 0;
    
    const firstCost = dataPoints[0].cost;
    const lastCost = dataPoints[dataPoints.length - 1].cost;
    
    return ((lastCost - firstCost) / firstCost) * 100;
  }

  private analyzeSeasonality(dataPoints: any[], period: 'daily' | 'weekly' | 'monthly'): any {
    // Simplified seasonality analysis
    const costs = dataPoints.map(d => d.cost);
    const avgCost = costs.reduce((sum, cost) => sum + cost, 0) / costs.length;
    
    const peaks = dataPoints
      .filter(d => d.cost > avgCost * 1.2)
      .map(d => d.date.toLocaleDateString());
    
    const valleys = dataPoints
      .filter(d => d.cost < avgCost * 0.8)
      .map(d => d.date.toLocaleDateString());
    
    return {
      pattern: peaks.length > 0 || valleys.length > 0 ? 'weekday_weekend' : 'none',
      peaks,
      valleys
    };
  }

  private calculateSavingsByCategory(recommendations: AIRecommendation[]) {
    const categories = ['compute', 'storage', 'database', 'network', 'automation'];
    
    return categories.map(category => {
      const categoryRecs = recommendations.filter(r => r.category === category);
      const potential = categoryRecs.reduce((sum, r) => sum + r.impact, 0);
      const realized = categoryRecs
        .filter(r => r.status === 'applied')
        .reduce((sum, r) => sum + r.impact, 0);
      
      return {
        category,
        potential,
        realized,
        percentage: potential > 0 ? (realized / potential) * 100 : 0
      };
    });
  }

  private calculateSavingsByProvider(resources: CloudResource[], recommendations: AIRecommendation[]) {
    const providers = ['aws', 'azure', 'gcp'] as CloudProvider[];
    
    return providers.map(provider => {
      const providerResources = resources.filter(r => r.provider === provider);
      const providerResourceIds = new Set(providerResources.map(r => r.id));
      
      const providerRecs = recommendations.filter(r => 
        r.resourceIds.some(id => providerResourceIds.has(id))
      );
      
      const potential = providerRecs.reduce((sum, r) => sum + r.impact, 0);
      const realized = providerRecs
        .filter(r => r.status === 'applied')
        .reduce((sum, r) => sum + r.impact, 0);
      
      return {
        provider,
        potential,
        realized
      };
    });
  }

  private calculateCategoryCompliance(resources: CloudResource[], category: string): number {
    // Mock compliance calculation
    switch (category) {
      case 'Cost Optimization':
        const underutilized = resources.filter(r => r.utilization < 30).length;
        return Math.max(0, 100 - (underutilized / resources.length) * 100);
      
      case 'Resource Tagging':
        const tagged = resources.filter(r => r.tags && r.tags.length > 0).length;
        return (tagged / resources.length) * 100;
      
      default:
        return 75 + Math.random() * 20; // Mock score
    }
  }

  private identifyComplianceIssues(resources: CloudResource[], category: string): string[] {
    const issues = [];
    
    switch (category) {
      case 'Cost Optimization':
        const underutilized = resources.filter(r => r.utilization < 30);
        if (underutilized.length > 0) {
          issues.push(`${underutilized.length} underutilized resources detected`);
        }
        break;
      
      case 'Resource Tagging':
        const untagged = resources.filter(r => !r.tags || r.tags.length === 0);
        if (untagged.length > 0) {
          issues.push(`${untagged.length} resources missing tags`);
        }
        break;
    }
    
    return issues;
  }

  private generateComplianceRecommendations(category: string, score: number): string[] {
    const recommendations = [];
    
    if (score < 70) {
      switch (category) {
        case 'Cost Optimization':
          recommendations.push('Implement automated rightsizing policies');
          recommendations.push('Set up cost alerts and budgets');
          break;
        
        case 'Resource Tagging':
          recommendations.push('Enforce mandatory tagging policies');
          recommendations.push('Implement automated tagging for new resources');
          break;
      }
    }
    
    return recommendations;
  }

  private calculateResourceCompliance(resource: CloudResource): number {
    let score = 100;
    
    // Utilization compliance
    if (resource.utilization < 30) score -= 30;
    
    // Tagging compliance
    if (!resource.tags || resource.tags.length === 0) score -= 20;
    
    // Status compliance
    if (resource.status === 'available' && resource.type.includes('volume')) score -= 25;
    
    return Math.max(0, score);
  }

  private identifyResourceViolations(resource: CloudResource): string[] {
    const violations = [];
    
    if (resource.utilization < 30) {
      violations.push('Low utilization detected');
    }
    
    if (!resource.tags || resource.tags.length === 0) {
      violations.push('Missing required tags');
    }
    
    if (resource.status === 'available' && resource.type.includes('volume')) {
      violations.push('Unused storage resource');
    }
    
    return violations;
  }
}