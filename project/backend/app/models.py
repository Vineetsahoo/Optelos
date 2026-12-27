from pydantic import ConfigDict, StrictBool, StringConstraints, BaseModel, Field
from typing import Annotated, List, Optional, Dict, Any
from datetime import datetime

# Pydantic models
class CloudCredentials(BaseModel):
    provider: str = Field(..., max_length=64, description="Cloud provider name")
    access_key: Optional[str] = Field(None, max_length=512)
    secret_key: Optional[str] = Field(None, max_length=512)
    subscription_id: Optional[str] = Field(None, max_length=512)
    tenant_id: Optional[str] = Field(None, max_length=512)
    client_id: Optional[str] = Field(None, max_length=512)
    client_secret: Optional[str] = Field(None, max_length=512)
    project_id: Optional[str] = Field(None, max_length=512)
    region: str = Field(..., max_length=64, description="Default region")
    is_active: bool = True

    model_config = {
        "json_schema_extra": {
            "example": {"provider": "aws", "access_key": "AKIA...", "secret_key": "...", "region": "us-east-1"}
        }
    }

class CloudResource(BaseModel):
    id: str
    name: str
    type: str
    provider: str
    region: str
    size: str
    cost: float
    utilization: float
    status: str
    tags: List[str] = []
    created_at: datetime
    last_modified: datetime
    metadata: Dict[str, Any] = {}
    

class Evidence(BaseModel):
    """What a saving was worked out from"""
    metric: str
    value: str
    rule: str
    window: str
    price_source: str
    monthly_before: float
    monthly_after: float


class AIRecommendation(BaseModel):
    id: str
    title: str
    description: str
    impact: float  # Monthly savings in USD
    confidence: float  # Percentage 0-100
    priority: str  # low, medium, high, critical
    category: str  # compute, storage, database, network, automation
    resource_ids: List[str]
    reasoning: str
    risks: List[str]
    estimated_time_hours: float
    playbook_template: str
    created_at: datetime
    status: str = "pending"
    evidence: Optional[Evidence] = None
    

class PlaybookExecution(BaseModel):
    id: str
    playbook_id: str
    status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    duration: Optional[int] = None
    resources_affected: List[str]
    actual_savings: Optional[float] = None
    triggered_by: str
    approved_by: Optional[str] = None
    error: Optional[str] = None
    

class Alert(BaseModel):
    id: str
    type: str
    severity: str
    title: str
    message: str
    resource_id: Optional[str] = None
    created_at: datetime
    acknowledged_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    metadata: Dict[str, Any] = {}
    

# Authentication models
class User(BaseModel):
    id: str
    email: str
    name: str
    role: str = "viewer"  # admin, manager, analyst, viewer
    permissions: List[str] = []
    created_at: datetime
    last_login_at: Optional[datetime] = None
    is_active: bool = True
    org_id: Optional[str] = Field(default=None, exclude=True)  # which organization the user belongs to; never sent to clients


class UserCreate(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    name: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = "viewer"

class NotificationPrefs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cost_alerts: StrictBool
    recommendations: StrictBool
    security_alerts: StrictBool


class UserUpdate(BaseModel):
    name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None

class UserLogin(BaseModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., max_length=128)

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: User

class CostMetric(BaseModel):
    timestamp: datetime
    provider: str
    service: str
    cost: float
    utilization: float
    resource_count: int
    

class AnsiblePlaybook(BaseModel):
    id: str
    name: str
    description: str
    content: str
    created_at: datetime
    updated_at: datetime
    created_by: str
    

