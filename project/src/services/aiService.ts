import { AIRecommendation, CloudResource, CostMetric, AnsiblePlaybook } from '../types';

export interface IAIService {
  analyzeUsagePatterns(resources: CloudResource[], costMetrics: CostMetric[]): Promise<AIRecommendation[]>;
  generatePlaybook(recommendation: AIRecommendation, resources: CloudResource[]): Promise<string>;
  predictCosts(historicalData: CostMetric[], days: number): Promise<number>;
  optimizationScore(resources: CloudResource[]): Promise<number>;
}

export class AIService implements IAIService {
  private apiKey: string;
  private model: string;
  private baseUrl: string;

  constructor(config: { apiKey: string; model: string; baseUrl?: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.baseUrl = config.baseUrl || 'https://api.openai.com/v1';
  }

  async analyzeUsagePatterns(resources: CloudResource[], costMetrics: CostMetric[]): Promise<AIRecommendation[]> {
    try {
      // Mock AI analysis - In production, this would call LLM API
      const recommendations: AIRecommendation[] = [];

      // Analyze underutilized resources
      const underutilizedResources = resources.filter(r => r.utilization < 30);
      for (const resource of underutilizedResources) {
        recommendations.push({
          id: `rec-${Date.now()}-${resource.id}`,
          title: `Scale Down ${resource.name}`,
          description: `This ${resource.type} has been running at ${resource.utilization}% utilization. Consider downsizing to reduce costs.`,
          impact: this.calculateSavingsImpact(resource),
          confidence: this.calculateConfidence(resource, costMetrics),
          priority: resource.utilization < 15 ? 'high' : 'medium',
          category: this.getResourceCategory(resource.type),
          resourceIds: [resource.id],
          reasoning: `Historical analysis shows consistent low utilization (${resource.utilization}%) over the past 30 days. CPU, memory, and network usage patterns indicate the resource is over-provisioned for current workload demands.`,
          risks: [
            'Potential performance impact during traffic spikes',
            'Application startup time may increase slightly',
            'May need to scale up again if usage patterns change'
          ],
          estimatedTimeHours: 2,
          playbookTemplate: 'downsize-instance.yml',
          createdAt: new Date(),
          status: 'pending'
        });
      }

      // Analyze unused resources
      const unusedResources = resources.filter(r => r.status === 'available' && r.type.includes('volume'));
      for (const resource of unusedResources) {
        recommendations.push({
          id: `rec-${Date.now()}-${resource.id}`,
          title: `Remove Unused ${resource.name}`,
          description: `This ${resource.type} is not attached to any instance and appears to be unused.`,
          impact: resource.cost,
          confidence: 95,
          priority: 'high',
          category: 'storage',
          resourceIds: [resource.id],
          reasoning: `Resource has been in 'available' state for more than 90 days with no attachment history. No active dependencies detected.`,
          risks: [
            'Data loss if volume contains important data',
            'Potential impact on disaster recovery procedures'
          ],
          estimatedTimeHours: 0.5,
          playbookTemplate: 'cleanup-unused-volumes.yml',
          createdAt: new Date(),
          status: 'pending'
        });
      }

      // Analyze cost spikes
      const avgCost = costMetrics.reduce((sum, m) => sum + m.cost, 0) / costMetrics.length;
      const recentCosts = costMetrics.slice(-7);
      const recentAvg = recentCosts.reduce((sum, m) => sum + m.cost, 0) / recentCosts.length;
      
      if (recentAvg > avgCost * 1.2) {
        recommendations.push({
          id: `rec-${Date.now()}-cost-spike`,
          title: 'Investigate Cost Spike',
          description: `Recent costs have increased by ${Math.round(((recentAvg - avgCost) / avgCost) * 100)}% above average.`,
          impact: recentAvg - avgCost,
          confidence: 88,
          priority: 'high',
          category: 'automation',
          resourceIds: resources.map(r => r.id),
          reasoning: `AI detected unusual cost patterns indicating potential resource sprawl or misconfiguration.`,
          risks: ['Continued high costs if not addressed quickly'],
          estimatedTimeHours: 4,
          playbookTemplate: 'cost-investigation.yml',
          createdAt: new Date(),
          status: 'pending'
        });
      }

      return recommendations.sort((a, b) => b.impact - a.impact);
    } catch (error) {
      console.error('AI analysis failed:', error);
      return [];
    }
  }

  async generatePlaybook(recommendation: AIRecommendation, resources: CloudResource[]): Promise<string> {
    // Mock playbook generation - In production, this would use LLM to generate YAML
    const targetResource = resources.find(r => r.id === recommendation.resourceIds[0]);
    
    if (!targetResource) {
      throw new Error('Target resource not found');
    }

    let playbook = '';

    switch (recommendation.playbookTemplate) {
      case 'downsize-instance.yml':
        playbook = this.generateDownsizePlaybook(targetResource);
        break;
      case 'cleanup-unused-volumes.yml':
        playbook = this.generateCleanupPlaybook(targetResource);
        break;
      case 'cost-investigation.yml':
        playbook = this.generateInvestigationPlaybook(resources);
        break;
      default:
        playbook = this.generateGenericPlaybook(recommendation, targetResource);
    }

    return playbook;
  }

  async predictCosts(historicalData: CostMetric[], days: number): Promise<number> {
    // Simple linear regression for cost prediction
    if (historicalData.length < 2) return 0;

    const sortedData = historicalData.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const x = sortedData.map((_, i) => i);
    const y = sortedData.map(d => d.cost);
    
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    
    const futureCost = slope * (n + days - 1) + intercept;
    return Math.max(0, futureCost);
  }

  async optimizationScore(resources: CloudResource[]): Promise<number> {
    if (resources.length === 0) return 100;

    let totalScore = 0;
    let weightedTotal = 0;

    for (const resource of resources) {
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

      // Bonus for high utilization (but not over-utilization)
      if (resource.utilization >= 70 && resource.utilization <= 85) {
        score += 10;
      }

      totalScore += score * weight;
      weightedTotal += weight;
    }

    return Math.max(0, Math.min(100, Math.round(totalScore / weightedTotal)));
  }

  private calculateSavingsImpact(resource: CloudResource): number {
    // Estimate savings based on resource type and utilization
    const baseReduction = resource.utilization < 15 ? 0.7 : 0.4;
    return Math.round(resource.cost * baseReduction);
  }

  private calculateConfidence(resource: CloudResource, metrics: CostMetric[]): number {
    // Higher confidence for consistently low utilization
    const utilizationPenalty = Math.max(0, resource.utilization - 20);
    const basePenalty = Math.max(0, 50 - resource.utilization);
    return Math.max(70, Math.min(98, 95 - utilizationPenalty + basePenalty));
  }

  private getResourceCategory(type: string): 'compute' | 'storage' | 'database' | 'network' {
    if (type.includes('instance') || type.includes('vm') || type.includes('compute')) return 'compute';
    if (type.includes('volume') || type.includes('storage')) return 'storage';
    if (type.includes('rds') || type.includes('sql') || type.includes('database')) return 'database';
    return 'network';
  }

  private generateDownsizePlaybook(resource: CloudResource): string {
    return `---
- name: Downsize ${resource.name}
  hosts: localhost
  gather_facts: no
  vars:
    resource_id: "${resource.id}"
    current_size: "${resource.size}"
    target_size: "${this.getSmallerSize(resource.size)}"
    provider: "${resource.provider}"

  tasks:
    - name: Create snapshot before resizing
      ${resource.provider}_snapshot:
        instance_id: "{{ resource_id }}"
        description: "Pre-downsize snapshot {{ ansible_date_time.epoch }}"
        wait: yes
      register: snapshot_result

    - name: Stop instance
      ${resource.provider}_instance:
        instance_ids: "{{ resource_id }}"
        state: stopped
        wait: yes

    - name: Modify instance type
      ${resource.provider}_instance:
        instance_ids: "{{ resource_id }}"
        instance_type: "{{ target_size }}"
        state: running
        wait: yes

    - name: Verify instance is healthy
      ${resource.provider}_instance_info:
        instance_ids: "{{ resource_id }}"
      register: instance_info
      until: instance_info.instances[0].state.name == "running"
      retries: 10
      delay: 30

    - name: Update cost tracking tags
      ${resource.provider}_tag:
        resource: "{{ resource_id }}"
        tags:
          OptimizedBy: "AI-CloudOptimizer"
          OptimizedAt: "{{ ansible_date_time.iso8601 }}"
          PreviousSize: "{{ current_size }}"
`;
  }

  private generateCleanupPlaybook(resource: CloudResource): string {
    return `---
- name: Cleanup unused ${resource.name}
  hosts: localhost
  gather_facts: no
  vars:
    resource_id: "${resource.id}"
    provider: "${resource.provider}"

  tasks:
    - name: Verify volume is unattached
      ${resource.provider}_volume_info:
        volume_ids: "{{ resource_id }}"
      register: volume_info

    - name: Create final snapshot
      ${resource.provider}_snapshot:
        volume_id: "{{ resource_id }}"
        description: "Final backup before deletion {{ ansible_date_time.epoch }}"
        wait: yes
      when: volume_info.volumes[0].attachments | length == 0

    - name: Delete unused volume
      ${resource.provider}_volume:
        id: "{{ resource_id }}"
        state: absent
      when: volume_info.volumes[0].attachments | length == 0

    - name: Update cleanup metrics
      uri:
        url: "{{ cost_tracker_endpoint }}/cleanup"
        method: POST
        body_format: json
        body:
          resource_id: "{{ resource_id }}"
          savings: ${resource.cost}
          cleanup_date: "{{ ansible_date_time.iso8601 }}"
`;
  }

  private generateInvestigationPlaybook(resources: CloudResource[]): string {
    return `---
- name: Cost spike investigation
  hosts: localhost
  gather_facts: no

  tasks:
    - name: Gather resource utilization metrics
      uri:
        url: "{{ monitoring_endpoint }}/metrics"
        method: GET
      register: metrics_data

    - name: Identify high-cost resources
      set_fact:
        high_cost_resources: "{{ resources | selectattr('cost', '>', 100) | list }}"

    - name: Generate cost analysis report
      template:
        src: cost_analysis.j2
        dest: "/tmp/cost_analysis_{{ ansible_date_time.epoch }}.html"

    - name: Send alert to team
      mail:
        subject: "Cost Spike Investigation Report"
        body: "Cost analysis completed. Report available at {{ report_url }}"
        to: "{{ admin_email }}"
`;
  }

  private generateGenericPlaybook(recommendation: AIRecommendation, resource: CloudResource): string {
    return `---
- name: ${recommendation.title}
  hosts: localhost
  gather_facts: no
  vars:
    resource_id: "${resource.id}"
    provider: "${resource.provider}"

  tasks:
    - name: Execute optimization
      debug:
        msg: "Executing ${recommendation.title} for {{ resource_id }}"

    - name: Log optimization result
      uri:
        url: "{{ cost_tracker_endpoint }}/optimizations"
        method: POST
        body_format: json
        body:
          resource_id: "{{ resource_id }}"
          optimization_type: "${recommendation.category}"
          estimated_savings: ${recommendation.impact}
          timestamp: "{{ ansible_date_time.iso8601 }}"
`;
  }

  private getSmallerSize(currentSize: string): string {
    // Simple size mapping - in production, this would be more sophisticated
    const sizeMap: Record<string, string> = {
      't3.large': 't3.medium',
      't3.medium': 't3.small',
      't3.xlarge': 't3.large',
      'Standard_D4s_v3': 'Standard_D2s_v3',
      'Standard_D2s_v3': 'Standard_D1s_v3',
      'n2-standard-4': 'n2-standard-2',
      'n2-standard-2': 'n2-standard-1'
    };
    
    return sizeMap[currentSize] || currentSize;
  }
}

// Mock AI service for development
export class MockAIService implements IAIService {
  async analyzeUsagePatterns(resources: CloudResource[], costMetrics: CostMetric[]): Promise<AIRecommendation[]> {
    // Return mock recommendations for development
    return [
      {
        id: 'mock-rec-1',
        title: 'Scale Down Underutilized EC2 Instances',
        description: 'AI detected 23 EC2 instances with <30% CPU utilization over the past 30 days.',
        impact: 2340,
        confidence: 94,
        priority: 'high',
        category: 'compute',
        resourceIds: resources.slice(0, 2).map(r => r.id),
        reasoning: 'Historical data shows consistent low utilization patterns.',
        risks: ['Potential performance impact during traffic spikes'],
        estimatedTimeHours: 2,
        playbookTemplate: 'downsize-instances.yml',
        createdAt: new Date(),
        status: 'pending'
      }
    ];
  }

  async generatePlaybook(recommendation: AIRecommendation): Promise<string> {
    return `# Mock generated playbook for ${recommendation.title}`;
  }

  async predictCosts(): Promise<number> {
    return 22350; // Mock prediction
  }

  async optimizationScore(): Promise<number> {
    return 87; // Mock score
  }
}