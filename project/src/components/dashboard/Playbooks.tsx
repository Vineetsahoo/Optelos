import React, { useState } from 'react';
import { FileText, Play, Download, Eye, GitBranch, Clock } from 'lucide-react';

export const Playbooks: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const playbooks = [
    {
      id: 1,
      name: 'scale-down-underutilized-instances.yml',
      description: 'Automatically scales down EC2 instances with consistently low CPU utilization',
      category: 'compute',
      version: '2.1.3',
      lastModified: '2024-01-15',
      executions: 23,
      successRate: 96,
      avgSavings: '$2,340',
      riskLevel: 'low',
      tasks: [
        'Gather instance utilization metrics',
        'Identify instances with <30% CPU for 7+ days', 
        'Check for auto-scaling group membership',
        'Create instance backup if needed',
        'Scale down to smaller instance type',
        'Verify application functionality'
      ]
    },
    {
      id: 2,
      name: 'cleanup-unused-ebs-volumes.yml', 
      description: 'Identifies and removes EBS volumes that are unattached and unused',
      category: 'storage',
      version: '1.8.2',
      lastModified: '2024-01-12',
      executions: 45,
      successRate: 99,
      avgSavings: '$1,847',
      riskLevel: 'medium',
      tasks: [
        'Scan for unattached EBS volumes',
        'Check volume age (>90 days)',
        'Verify no backup dependencies',
        'Create final snapshot if needed',
        'Delete unused volumes',
        'Update cost tracking'
      ]
    },
    {
      id: 3,
      name: 'optimize-rds-instance-sizing.yml',
      description: 'Rightsizes RDS instances based on actual usage patterns',
      category: 'database',
      version: '3.0.1',
      lastModified: '2024-01-10',
      executions: 12,
      successRate: 87,
      avgSavings: '$1,234',
      riskLevel: 'high',
      tasks: [
        'Analyze RDS performance metrics',
        'Calculate optimal instance size',
        'Schedule maintenance window',
        'Create database snapshot',
        'Modify instance class',
        'Monitor post-change performance'
      ]
    },
    {
      id: 4,
      name: 'setup-dev-environment-scheduling.yml',
      description: 'Implements automated start/stop scheduling for development resources',
      category: 'automation',
      version: '1.5.4',
      lastModified: '2024-01-08',
      executions: 8,
      successRate: 91,
      avgSavings: '$892',
      riskLevel: 'low',
      tasks: [
        'Identify development environments',
        'Create Lambda scheduling functions',
        'Set up CloudWatch events',
        'Configure start/stop times',
        'Test scheduling functionality',
        'Enable monitoring alerts'
      ]
    }
  ];

  const categories = [
    { id: 'all', name: 'All Playbooks', count: playbooks.length },
    { id: 'compute', name: 'Compute', count: playbooks.filter(p => p.category === 'compute').length },
    { id: 'storage', name: 'Storage', count: playbooks.filter(p => p.category === 'storage').length },
    { id: 'database', name: 'Database', count: playbooks.filter(p => p.category === 'database').length },
    { id: 'automation', name: 'Automation', count: playbooks.filter(p => p.category === 'automation').length }
  ];

  const filteredPlaybooks = selectedCategory === 'all' 
    ? playbooks 
    : playbooks.filter(p => p.category === selectedCategory);

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'low': return 'text-green-400 bg-green-400/10';
      case 'medium': return 'text-yellow-400 bg-yellow-400/10';
      case 'high': return 'text-red-400 bg-red-400/10';
      default: return 'text-slate-400 bg-slate-400/10';
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'compute': return 'text-blue-400 bg-blue-400/10';
      case 'storage': return 'text-orange-400 bg-orange-400/10';
      case 'database': return 'text-purple-400 bg-purple-400/10';
      case 'automation': return 'text-green-400 bg-green-400/10';
      default: return 'text-slate-400 bg-slate-400/10';
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-orange-500 to-red-600 rounded-3xl flex items-center justify-center shadow-lg">
                <FileText className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-orange-600 to-red-600 dark:from-white dark:via-orange-300 dark:to-red-300 bg-clip-text text-transparent">
                  Ansible Playbooks
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Automated, auditable optimization playbooks generated by AI
                </p>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-orange-500 to-red-600 rounded-3xl flex items-center justify-center shadow-lg">
              <GitBranch className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Playbooks</p>
              <p className="text-2xl font-bold text-white">{playbooks.length}</p>
            </div>
            <FileText className="w-8 h-8 text-orange-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Executions</p>
              <p className="text-2xl font-bold text-white">
                {playbooks.reduce((sum, p) => sum + p.executions, 0)}
              </p>
            </div>
            <Play className="w-8 h-8 text-blue-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Avg Success Rate</p>
              <p className="text-2xl font-bold text-green-400">
                {Math.round(playbooks.reduce((sum, p) => sum + p.successRate, 0) / playbooks.length)}%
              </p>
            </div>
            <div className="w-8 h-8 text-green-400 flex items-center justify-center font-bold text-xl">✓</div>
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Est. Total Savings</p>
              <p className="text-2xl font-bold text-green-400">$6,313</p>
            </div>
            <div className="w-8 h-8 text-green-400 flex items-center justify-center font-bold text-xl">$</div>
          </div>
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2 mb-8">
        {categories.map(category => (
          <button
            key={category.id}
            onClick={() => setSelectedCategory(category.id)}
            className={`px-4 py-2 rounded-lg transition-colors ${
              selectedCategory === category.id
                ? 'bg-blue-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {category.name} ({category.count})
          </button>
        ))}
      </div>

      {/* Playbooks Grid */}
      <div className="space-y-6">
        {filteredPlaybooks.map(playbook => (
          <div key={playbook.id} className="bg-slate-800 rounded-xl p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-orange-600 rounded-lg flex items-center justify-center">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-white">{playbook.name}</h3>
                  <p className="text-slate-400">{playbook.description}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getCategoryColor(playbook.category)}`}>
                  {playbook.category}
                </span>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getRiskColor(playbook.riskLevel)}`}>
                  {playbook.riskLevel} risk
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="flex items-center space-x-2">
                <GitBranch className="w-4 h-4 text-slate-400" />
                <span className="text-slate-400 text-sm">Version:</span>
                <span className="text-white font-mono">{playbook.version}</span>
              </div>
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-slate-400" />
                <span className="text-slate-400 text-sm">Modified:</span>
                <span className="text-white">{playbook.lastModified}</span>
              </div>
              <div className="flex items-center space-x-2">
                <Play className="w-4 h-4 text-slate-400" />
                <span className="text-slate-400 text-sm">Executions:</span>
                <span className="text-white">{playbook.executions}</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-4 h-4 text-slate-400 flex items-center justify-center font-bold">$</div>
                <span className="text-slate-400 text-sm">Avg Savings:</span>
                <span className="text-green-400 font-medium">{playbook.avgSavings}</span>
              </div>
            </div>

            <div className="bg-slate-700 rounded-lg p-4 mb-4">
              <h4 className="font-medium text-white mb-3">Playbook Tasks</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {playbook.tasks.map((task, index) => (
                  <div key={index} className="flex items-center space-x-2 text-sm">
                    <div className="w-1.5 h-1.5 bg-blue-400 rounded-full"></div>
                    <span className="text-slate-300">{task}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <span className="text-slate-400 text-sm">Success Rate:</span>
                  <div className="flex items-center space-x-2">
                    <div className="w-20 bg-slate-600 rounded-full h-2">
                      <div 
                        className="bg-green-400 h-2 rounded-full"
                        style={{ width: `${playbook.successRate}%` }}
                      ></div>
                    </div>
                    <span className="text-green-400 text-sm font-medium">{playbook.successRate}%</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button className="flex items-center space-x-2 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors">
                  <Eye className="w-4 h-4" />
                  <span>View Code</span>
                </button>
                <button className="flex items-center space-x-2 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors">
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
                <button className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                  <Play className="w-4 h-4" />
                  <span>Execute</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};