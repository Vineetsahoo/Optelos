import { AnsiblePlaybook, PlaybookExecution, ExecutionLog, AIRecommendation, CloudResource } from '../types';

export interface IPlaybookService {
  getPlaybooks(): Promise<AnsiblePlaybook[]>;
  getPlaybook(id: string): Promise<AnsiblePlaybook | null>;
  executePlaybook(playbookId: string, variables?: Record<string, any>): Promise<string>;
  getExecution(executionId: string): Promise<PlaybookExecution | null>;
  getExecutionLogs(executionId: string): Promise<ExecutionLog[]>;
  generatePlaybookFromRecommendation(recommendation: AIRecommendation, resources: CloudResource[]): Promise<AnsiblePlaybook>;
}

export class PlaybookService implements IPlaybookService {
  private apiUrl: string;

  constructor(apiUrl: string = '/api') {
    this.apiUrl = apiUrl;
  }

  async getPlaybooks(): Promise<AnsiblePlaybook[]> {
    // Mock playbooks - In production, this would fetch from API
    return [
      {
        id: 'pb-001',
        name: 'scale-down-underutilized-instances.yml',
        description: 'Automatically scales down EC2 instances with consistently low CPU utilization',
        version: '2.1.3',
        category: 'compute',
        riskLevel: 'low',
        tasks: [
          {
            id: 'task-001',
            name: 'Gather instance utilization metrics',
            module: 'cloudwatch_metric_data',
            parameters: {
              metric_name: 'CPUUtilization',
              namespace: 'AWS/EC2',
              start_time: '{{ (ansible_date_time.epoch | int - 604800) | int }}',
              end_time: '{{ ansible_date_time.epoch }}'
            }
          },
          {
            id: 'task-002',
            name: 'Identify instances with <30% CPU for 7+ days',
            module: 'set_fact',
            parameters: {
              underutilized_instances: '{{ instances | selectattr("avg_cpu", "<", 30) | list }}'
            }
          },
          {
            id: 'task-003',
            name: 'Create instance backup if needed',
            module: 'ec2_snapshot',
            parameters: {
              instance_id: '{{ item.id }}',
              description: 'Pre-optimization backup {{ ansible_date_time.epoch }}'
            },
            conditions: ['item.backup_required | default(true)']
          },
          {
            id: 'task-004',
            name: 'Scale down to smaller instance type',
            module: 'ec2_instance',
            parameters: {
              instance_ids: '{{ item.id }}',
              instance_type: '{{ item.recommended_size }}',
              state: 'running',
              wait: true
            }
          }
        ],
        variables: {
          cpu_threshold: 30,
          monitoring_days: 7,
          create_backup: true
        },
        executionHistory: [],
        createdAt: new Date('2024-01-01'),
        lastModified: new Date('2024-01-15'),
        averageSavings: 2340,
        successRate: 96,
        totalExecutions: 23
      },
      {
        id: 'pb-002',
        name: 'cleanup-unused-ebs-volumes.yml',
        description: 'Identifies and removes EBS volumes that are unattached and unused',
        version: '1.8.2',
        category: 'storage',
        riskLevel: 'medium',
        tasks: [
          {
            id: 'task-011',
            name: 'Scan for unattached EBS volumes',
            module: 'ec2_vol_info',
            parameters: {
              filters: {
                'attachment.status': 'detached'
              }
            }
          },
          {
            id: 'task-012',
            name: 'Check volume age (>90 days)',
            module: 'set_fact',
            parameters: {
              old_volumes: '{{ volumes | selectattr("create_time", "<", cutoff_date) | list }}'
            }
          },
          {
            id: 'task-013',
            name: 'Create final snapshot if needed',
            module: 'ec2_snapshot',
            parameters: {
              volume_id: '{{ item.id }}',
              description: 'Final backup before cleanup {{ ansible_date_time.epoch }}'
            }
          },
          {
            id: 'task-014',
            name: 'Delete unused volumes',
            module: 'ec2_vol',
            parameters: {
              id: '{{ item.id }}',
              state: 'absent'
            }
          }
        ],
        variables: {
          age_threshold_days: 90,
          create_final_backup: true
        },
        executionHistory: [],
        createdAt: new Date('2024-01-01'),
        lastModified: new Date('2024-01-12'),
        averageSavings: 1847,
        successRate: 99,
        totalExecutions: 45
      }
    ];
  }

  async getPlaybook(id: string): Promise<AnsiblePlaybook | null> {
    const playbooks = await this.getPlaybooks();
    return playbooks.find(p => p.id === id) || null;
  }

  async executePlaybook(playbookId: string, variables: Record<string, any> = {}): Promise<string> {
    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Mock execution - In production, this would trigger actual Ansible execution
    console.log(`Executing playbook ${playbookId} with variables:`, variables);
    
    // Simulate execution tracking
    setTimeout(() => {
      this.updateExecutionStatus(executionId, 'running');
    }, 1000);
    
    setTimeout(() => {
      this.updateExecutionStatus(executionId, 'completed');
    }, 5000);
    
    return executionId;
  }

  async getExecution(executionId: string): Promise<PlaybookExecution | null> {
    // Mock execution data
    return {
      id: executionId,
      playbookId: 'pb-001',
      status: 'running',
      startedAt: new Date(),
      resourcesAffected: ['i-0x8f9a2b1c', 'i-0y7e3d4f5g'],
      logs: [],
      triggeredBy: 'user',
      approvedBy: 'john.doe@company.com'
    };
  }

  async getExecutionLogs(executionId: string): Promise<ExecutionLog[]> {
    // Mock execution logs
    return [
      {
        timestamp: new Date(),
        level: 'info',
        message: 'Starting playbook execution',
        taskId: 'task-001'
      },
      {
        timestamp: new Date(),
        level: 'info',
        message: 'Gathering instance metrics...',
        taskId: 'task-001'
      },
      {
        timestamp: new Date(),
        level: 'info',
        message: 'Found 3 underutilized instances',
        taskId: 'task-002'
      }
    ];
  }

  async generatePlaybookFromRecommendation(recommendation: AIRecommendation, resources: CloudResource[]): Promise<AnsiblePlaybook> {
    const playbook: AnsiblePlaybook = {
      id: `pb-generated-${Date.now()}`,
      name: `${recommendation.title.toLowerCase().replace(/\s+/g, '-')}.yml`,
      description: recommendation.description,
      version: '1.0.0',
      category: recommendation.category,
      riskLevel: recommendation.priority === 'high' ? 'medium' : 'low',
      tasks: this.generateTasksFromRecommendation(recommendation, resources),
      variables: this.generateVariablesFromRecommendation(recommendation),
      executionHistory: [],
      createdAt: new Date(),
      lastModified: new Date(),
      averageSavings: recommendation.impact,
      successRate: 100, // New playbook
      totalExecutions: 0
    };

    return playbook;
  }

  private generateTasksFromRecommendation(recommendation: AIRecommendation, resources: CloudResource[]) {
    const tasks = [];
    const targetResource = resources.find(r => r.id === recommendation.resourceIds[0]);
    
    if (!targetResource) return [];

    switch (recommendation.category) {
      case 'compute':
        tasks.push(
          {
            id: 'task-001',
            name: 'Create pre-optimization snapshot',
            module: `${targetResource.provider}_snapshot`,
            parameters: {
              instance_id: '{{ target_instance_id }}',
              description: 'Pre-optimization backup {{ ansible_date_time.epoch }}'
            }
          },
          {
            id: 'task-002',
            name: 'Stop instance for resizing',
            module: `${targetResource.provider}_instance`,
            parameters: {
              instance_ids: '{{ target_instance_id }}',
              state: 'stopped',
              wait: true
            }
          },
          {
            id: 'task-003',
            name: 'Modify instance size',
            module: `${targetResource.provider}_instance`,
            parameters: {
              instance_ids: '{{ target_instance_id }}',
              instance_type: '{{ new_instance_type }}',
              state: 'running',
              wait: true
            }
          }
        );
        break;
        
      case 'storage':
        tasks.push(
          {
            id: 'task-001',
            name: 'Verify volume is unattached',
            module: `${targetResource.provider}_volume_info`,
            parameters: {
              volume_ids: '{{ target_volume_id }}'
            }
          },
          {
            id: 'task-002',
            name: 'Create final snapshot',
            module: `${targetResource.provider}_snapshot`,
            parameters: {
              volume_id: '{{ target_volume_id }}',
              description: 'Final backup before deletion'
            }
          },
          {
            id: 'task-003',
            name: 'Delete unused volume',
            module: `${targetResource.provider}_volume`,
            parameters: {
              id: '{{ target_volume_id }}',
              state: 'absent'
            }
          }
        );
        break;
    }

    // Add common reporting task
    tasks.push({
      id: 'task-final',
      name: 'Update optimization metrics',
      module: 'uri',
      parameters: {
        url: '{{ metrics_endpoint }}/optimizations',
        method: 'POST',
        body_format: 'json',
        body: {
          resource_id: '{{ target_resource_id }}',
          optimization_type: recommendation.category,
          estimated_savings: recommendation.impact,
          timestamp: '{{ ansible_date_time.iso8601 }}'
        }
      }
    });

    return tasks;
  }

  private generateVariablesFromRecommendation(recommendation: AIRecommendation) {
    return {
      target_resource_id: recommendation.resourceIds[0],
      optimization_type: recommendation.category,
      estimated_savings: recommendation.impact,
      confidence_level: recommendation.confidence,
      create_backup: recommendation.priority !== 'low',
      notification_email: '{{ admin_email }}'
    };
  }

  private updateExecutionStatus(executionId: string, status: 'pending' | 'running' | 'completed' | 'failed') {
    console.log(`Execution ${executionId} status updated to: ${status}`);
    // In production, this would update the database and notify WebSocket clients
  }

  // Utility method to convert playbook to YAML
  generateYAML(playbook: AnsiblePlaybook): string {
    const yamlHeader = `---
# Generated by AI Cloud Cost Optimizer
# Playbook: ${playbook.name}
# Description: ${playbook.description}
# Version: ${playbook.version}
# Risk Level: ${playbook.riskLevel}
# Category: ${playbook.category}

- name: ${playbook.description}
  hosts: localhost
  gather_facts: yes
  vars:`;

    const varsSection = Object.entries(playbook.variables)
      .map(([key, value]) => `    ${key}: ${typeof value === 'string' ? `"${value}"` : value}`)
      .join('\n');

    const tasksSection = `
  tasks:`;

    const tasksList = playbook.tasks.map(task => {
      let taskYaml = `    - name: ${task.name}
      ${task.module}:`;
      
      Object.entries(task.parameters).forEach(([key, value]) => {
        taskYaml += `\n        ${key}: ${typeof value === 'string' ? `"${value}"` : value}`;
      });

      if (task.conditions && task.conditions.length > 0) {
        taskYaml += `\n      when: ${task.conditions.join(' and ')}`;
      }

      if (task.retries) {
        taskYaml += `\n      retries: ${task.retries}`;
      }

      if (task.timeout) {
        taskYaml += `\n      timeout: ${task.timeout}`;
      }

      return taskYaml;
    }).join('\n\n');

    return `${yamlHeader}\n${varsSection}\n${tasksSection}\n${tasksList}`;
  }

  // Template management methods
  async getPlaybookTemplates(): Promise<string[]> {
    return [
      'compute-optimization.yml',
      'storage-cleanup.yml',
      'database-rightsizing.yml',
      'network-optimization.yml',
      'cost-investigation.yml',
      'security-hardening.yml'
    ];
  }

  async validatePlaybook(playbook: AnsiblePlaybook): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Basic validation
    if (!playbook.name || !playbook.name.endsWith('.yml')) {
      errors.push('Playbook name must end with .yml');
    }

    if (!playbook.description || playbook.description.length < 10) {
      errors.push('Description must be at least 10 characters long');
    }

    if (playbook.tasks.length === 0) {
      errors.push('Playbook must have at least one task');
    }

    // Task validation
    playbook.tasks.forEach((task, index) => {
      if (!task.name) {
        errors.push(`Task ${index + 1} must have a name`);
      }
      if (!task.module) {
        errors.push(`Task ${index + 1} must specify a module`);
      }
    });

    return {
      valid: errors.length === 0,
      errors
    };
  }
}