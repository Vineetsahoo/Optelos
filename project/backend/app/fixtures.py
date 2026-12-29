from datetime import datetime, timedelta
import uuid

from app.models import CloudResource, AIRecommendation, Alert, User, AnsiblePlaybook

class SampleData:
    """Built-in demo data. Replaced by seed fixtures when the database lands (epic E2)."""

    def _init_mock_data(self):
        # Initialize with mock data
        self.resources = [
            CloudResource(
                id="i-0x8f9a2b1c3d4e5f6g",
                name="web-server-prod-01",
                type="ec2_instance",
                provider="aws",
                region="us-east-1",
                size="t3.large",
                cost=67.32,
                utilization=23.5,
                status="running",
                tags=["production", "web-server"],
                created_at=datetime.now() - timedelta(days=30),
                last_modified=datetime.now(),
                metadata={"instance_type": "t3.large", "availability_zone": "us-east-1a"}
            ),
            CloudResource(
                id="vol-0abc123def456ghi",
                name="backup-storage-prod",
                type="ebs_volume",
                provider="aws",
                region="us-east-1",
                size="500GB",
                cost=50.00,
                utilization=12.0,
                status="available",
                tags=["backup", "storage"],
                created_at=datetime.now() - timedelta(days=90),
                last_modified=datetime.now(),
                metadata={"volume_type": "gp3", "iops": 3000}
            ),
            CloudResource(
                id="vm-azure-prod-001",
                name="database-server-prod",
                type="azure_vm",
                provider="azure",
                region="eastus",
                size="Standard_D4s_v3",
                cost=142.80,
                utilization=78.0,
                status="running",
                tags=["production", "database"],
                created_at=datetime.now() - timedelta(days=45),
                last_modified=datetime.now(),
                metadata={"resource_group": "prod-rg", "vm_size": "Standard_D4s_v3"}
            ),
            CloudResource(
                id="gcp-instance-analytics-01",
                name="analytics-worker-prod",
                type="gcp_compute",
                provider="gcp",
                region="us-central1",
                size="n2-standard-4",
                cost=125.44,
                utilization=91.0,
                status="running",
                tags=["analytics", "worker"],
                created_at=datetime.now() - timedelta(days=15),
                last_modified=datetime.now(),
                metadata={"machine_type": "n2-standard-4", "zone": "us-central1-a"}
            )
        ]
        
        # Initialize mock recommendations
        self._generate_initial_recommendations()
        
        # Initialize mock alerts
        self._generate_initial_alerts()
        
        # Initialize mock users
        self._generate_initial_users()
        
        # Initialize mock playbooks
        self._generate_initial_playbooks()
    
    def _generate_initial_recommendations(self):
        """Generate initial mock recommendations"""
        self.recommendations = [
            AIRecommendation(
                id=f"rec-{uuid.uuid4().hex[:8]}",
                title="Scale Down Underutilized EC2 Instance",
                description="EC2 instance web-server-prod-01 showing low utilization patterns",
                impact=33.66,  # t3.large to t3.medium halves the 67.32 cost
                confidence=94.0,
                priority="high",
                category="compute",
                resource_ids=["i-0x8f9a2b1c3d4e5f6g"],
                reasoning="Historical analysis shows consistent low utilization (23.5%) over the past 30 days",
                risks=["Potential performance impact during traffic spikes"],
                estimated_time_hours=2.0,
                playbook_template="downsize-instance.yml",
                created_at=datetime.now() - timedelta(hours=2),
                status="pending"
            ),
            AIRecommendation(
                id=f"rec-{uuid.uuid4().hex[:8]}",
                title="Remove Unused EBS Volume",
                description="EBS volume backup-storage-prod appears to be unused",
                impact=50.00,
                confidence=98.0,
                priority="medium",
                category="storage",
                resource_ids=["vol-0abc123def456ghi"],
                reasoning="Volume has been unattached for 90+ days with no recent access",
                risks=["Data loss if volume contains important backups"],
                estimated_time_hours=0.5,
                playbook_template="cleanup-unused-volumes.yml",
                created_at=datetime.now() - timedelta(hours=1),
                status="pending"
            ),
            AIRecommendation(
                id=f"rec-{uuid.uuid4().hex[:8]}",
                title="Optimize Azure VM Size",
                description="Azure VM could benefit from reserved instance pricing",
                impact=85.50,
                confidence=87.0,
                priority="medium",
                category="compute",
                resource_ids=["vm-azure-prod-001"],
                reasoning="High utilization patterns indicate good candidate for reserved instances",
                risks=["Commitment required for 1-3 years"],
                estimated_time_hours=1.0,
                playbook_template="azure-reserved-instances.yml",
                created_at=datetime.now() - timedelta(minutes=30),
                status="pending"
            )
        ]
    
    def _generate_initial_alerts(self):
        """Generate initial mock alerts"""
        self.alerts = [
            Alert(
                id=f"alert-{uuid.uuid4().hex[:8]}",
                type="cost_spike",
                severity="medium",
                title="Cost Increase Detected",
                message="AWS costs have increased by 15% over the past week",
                resource_id=None,
                created_at=datetime.now() - timedelta(hours=3),
                metadata={"cost_increase": 15.2, "period": "7_days"}
            ),
            Alert(
                id=f"alert-{uuid.uuid4().hex[:8]}",
                type="underutilization",
                severity="low",
                title="Underutilized Resource",
                message="EC2 instance web-server-prod-01 running at 23% utilization",
                resource_id="i-0x8f9a2b1c3d4e5f6g",
                created_at=datetime.now() - timedelta(hours=1),
                metadata={"utilization": 23.5, "threshold": 30}
            )
        ]
    
    def _generate_initial_users(self):
        """Generate initial mock users"""
        # Create default admin user
        admin_user = User(
            id="admin-001",
            email="admin@company.com",
            name="System Administrator",
            role="admin",
            permissions=[
                "view_dashboard", "view_inventory", "view_recommendations",
                "approve_optimizations", "execute_playbooks", "manage_settings",
                "manage_users", "view_audit_logs"
            ],
            created_at=datetime.now() - timedelta(days=30),
            last_login_at=datetime.now() - timedelta(hours=1),
            is_active=True
        )
        
        # Create analyst user
        analyst_user = User(
            id="analyst-001",
            email="analyst@company.com",
            name="Cost Analyst",
            role="analyst",
            permissions=[
                "view_dashboard", "view_inventory", "view_recommendations",
                "approve_optimizations", "view_audit_logs"
            ],
            created_at=datetime.now() - timedelta(days=20),
            last_login_at=datetime.now() - timedelta(hours=3),
            is_active=True
        )
        
        self.users[admin_user.email] = admin_user
        self.users[analyst_user.email] = analyst_user
        
    
    def _generate_initial_playbooks(self):
        """Generate initial mock playbooks"""
        self.playbooks = [
            AnsiblePlaybook(
                id="pb-downsize-ec2",
                name="Downsize EC2 Instance",
                description="Safely downsize EC2 instances with backup and verification",
                content=self._get_downsize_playbook_content(),
                created_at=datetime.now() - timedelta(days=10),
                updated_at=datetime.now() - timedelta(days=5),
                created_by="admin@company.com"
            ),
            AnsiblePlaybook(
                id="pb-cleanup-volumes",
                name="Cleanup Unused EBS Volumes",
                description="Remove unused EBS volumes after creating snapshots",
                content=self._get_cleanup_playbook_content(),
                created_at=datetime.now() - timedelta(days=8),
                updated_at=datetime.now() - timedelta(days=2),
                created_by="admin@company.com"
            )
        ]

    def _get_downsize_playbook_content(self) -> str:
        return """---
- name: Downsize EC2 Instance Safely
  hosts: localhost
  gather_facts: no
  vars:
    instance_id: "{{ target_instance }}"
    new_instance_type: "{{ target_size }}"
    
  tasks:
    - name: Create AMI backup
      amazon.aws.ec2_ami:
        instance_id: "{{ instance_id }}"
        name: "backup-{{ instance_id }}-{{ ansible_date_time.epoch }}"
        description: "Pre-downsize backup"
        wait: yes
        
    - name: Stop instance
      amazon.aws.ec2_instance:
        instance_ids: "{{ instance_id }}"
        state: stopped
        wait: yes
        
    - name: Modify instance type
      amazon.aws.ec2_instance:
        instance_ids: "{{ instance_id }}"
        instance_type: "{{ new_instance_type }}"
        state: running
        wait: yes"""
    
    def _get_cleanup_playbook_content(self) -> str:
        return """---
- name: Cleanup Unused EBS Volumes
  hosts: localhost
  gather_facts: no
  vars:
    volume_id: "{{ target_volume }}"
    
  tasks:
    - name: Create snapshot before deletion
      amazon.aws.ec2_snapshot:
        volume_id: "{{ volume_id }}"
        description: "Final backup before deletion"
        wait: yes
        
    - name: Delete unused volume
      amazon.aws.ec2_vol:
        id: "{{ volume_id }}"
        state: absent"""



class Sample(SampleData):
    """Builds the demo records in memory; app.seed writes them to the database"""

    def __init__(self):
        self.resources, self.recommendations, self.alerts, self.playbooks = [], [], [], []
        self.users = {}
        self._init_mock_data()

