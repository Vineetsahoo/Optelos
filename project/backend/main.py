# AI Cloud Cost Optimizer - Backend API

from fastapi import FastAPI, HTTPException, Depends, Request, WebSocket, WebSocketDisconnect, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta
from contextlib import asynccontextmanager
import asyncio
import json
import logging
import os
import uuid
import random
import hashlib
import secrets
import time

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Lifespan event handler
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    alerts_task = asyncio.create_task(generate_periodic_alerts())  # keep a reference or it can be garbage collected
    logger.info("AI Cloud Cost Optimizer API started successfully")
    yield
    # Shutdown
    alerts_task.cancel()
    logger.info("AI Cloud Cost Optimizer API shutting down")

app = FastAPI(
    title="AI Cloud Cost Optimizer API",
    description="Backend API for AI-powered cloud cost optimization platform",
    version="1.0.0",
    lifespan=lifespan
)

# Registered before CORS so CORS stays outermost: a crash then still reaches the browser as a readable
# 500 with an id to find in the log, instead of a bare network/CORS error.
MAX_BODY_BYTES = int(os.getenv("MAX_BODY_BYTES", "1000000"))
SECURITY_HEADERS = {"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer"}

@app.middleware("http")
async def log_unhandled_errors(request: Request, call_next):
    try:
        # shortcut: only the Content-Length header is checked, so a chunked upload is not capped; put a proxy limit in front for production
        if int(request.headers.get("content-length") or 0) > MAX_BODY_BYTES:
            response = JSONResponse(status_code=413, content={"detail": f"Request body is larger than {MAX_BODY_BYTES} bytes"})
        else:
            response = await call_next(request)
            if request.method != "GET" and response.status_code < 400:
                try:
                    save_state()
                except OSError:  # the change already happened in memory: say so in the log, don't tell the client it failed
                    logger.exception("Could not save state to %s", DATA_FILE)
    except Exception:
        error_id = uuid.uuid4().hex[:8]
        logger.exception("Unhandled error %s on %s %s", error_id, request.method, request.url.path)
        response = JSONResponse(status_code=500, content={"detail": f"Internal server error (id {error_id}). See the backend log."})
    response.headers.update(SECURITY_HEADERS)
    return response

@app.exception_handler(RequestValidationError)
async def validation_failed(request: Request, exc: RequestValidationError):
    # FastAPI's default body echoes the submitted value, and fails to serialise it when it is Infinity or NaN; send only where and why
    return JSONResponse(status_code=422, content={"detail": [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]})

@app.exception_handler(RecursionError)
async def too_deeply_nested(request: Request, exc: RecursionError):
    return JSONResponse(status_code=400, content={"detail": "Request body is nested too deeply"})


# CORS middleware: comma-separated CORS_ORIGINS env var, defaulting to the local dev servers
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()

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
    

class UserCreate(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    name: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = "viewer"

class UserUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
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
    

# In-memory storage (replace with database in production)
class DataStore:
    def __init__(self):
        self.resources: List[CloudResource] = []
        self.recommendations: List[AIRecommendation] = []
        self.executions: List[PlaybookExecution] = []
        self.alerts: List[Alert] = []
        self.credentials: Dict[str, CloudCredentials] = {}
        self.users: Dict[str, User] = {}
        self.user_passwords: Dict[str, str] = {}  # email -> hashed_password
        self.playbooks: List[AnsiblePlaybook] = []
        self._init_mock_data()
    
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
                impact=125.50,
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
        
        # Store hashed passwords (password123 for all users)
        self.user_passwords[admin_user.email] = self._hash_password("password123")
        self.user_passwords[analyst_user.email] = self._hash_password("password123")
    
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
    
    def _hash_password(self, password: str) -> str:
        """Salted scrypt hash, stored as 'scrypt$<salt>$<hash>'"""
        salt = secrets.token_bytes(16)
        return f"scrypt${salt.hex()}${hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1).hex()}"

    @staticmethod
    def _verify_password(password: str, stored: str) -> bool:
        try:
            _, salt, digest = stored.split("$")
            check = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
        except ValueError:
            return False
        return secrets.compare_digest(check.hex(), digest)
    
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

data_store = DataStore()

# WebSocket connection manager
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")

    async def broadcast(self, data: dict):
        if self.active_connections:
            message = json.dumps(data, default=str)
            for connection in self.active_connections.copy():
                try:
                    await connection.send_text(message)
                except Exception as e:
                    logger.error(f"Error sending message to WebSocket: {e}")
                    self.disconnect(connection)

manager = ConnectionManager()

PROVIDERS = ["aws", "azure", "gcp", "digitalocean"]

# Authentication utilities
# shortcut: opaque tokens kept in memory, lost on restart; switch to signed JWTs when there is a real DB
active_tokens: Dict[str, tuple] = {}  # sha256(token) -> (email, expires_at); only hashes are stored or saved

def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

# --- Persistence ---------------------------------------------------------------------------
# State is saved to one JSON file after every successful write request and loaded at start-up, so a
# restart keeps users, sessions, recommendations and executions. DATA_FILE="" turns it off (tests).
# shortcut: a single JSON file, not a database; move to SQLite/Postgres before running more than one worker.
DATA_FILE = os.getenv("DATA_FILE", os.path.join(os.path.dirname(os.path.abspath(__file__)), "data.json"))
_LISTS = {"resources": CloudResource, "recommendations": AIRecommendation, "executions": PlaybookExecution,
          "alerts": Alert, "playbooks": AnsiblePlaybook}

def save_state() -> None:
    if not DATA_FILE:
        return
    state = {name: [m.model_dump(mode="json") for m in getattr(data_store, name)] for name in _LISTS}
    state["users"] = {k: u.model_dump(mode="json") for k, u in data_store.users.items()}
    state["user_passwords"] = data_store.user_passwords
    # Provider secrets are never written to disk; only which providers are connected and their region
    state["credentials"] = {k: c.model_dump(mode="json", include={"provider", "region", "is_active"}) for k, c in data_store.credentials.items()}
    state["tokens"] = {k: [email, exp.isoformat()] for k, (email, exp) in active_tokens.items()}
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(state, f)
    os.replace(tmp, DATA_FILE)  # atomic: a crash mid-write cannot leave a half-written file

def load_state() -> None:
    if not DATA_FILE or not os.path.exists(DATA_FILE):
        return
    try:
        with open(DATA_FILE) as f:
            state = json.load(f)
        loaded = {name: [model.model_validate(x) for x in state[name]] for name, model in _LISTS.items()}
        users = {k: User.model_validate(u) for k, u in state["users"].items()}
        creds = {k: CloudCredentials.model_validate(c) for k, c in state["credentials"].items()}
        tokens = {k: (email, datetime.fromisoformat(exp)) for k, (email, exp) in state["tokens"].items()}
    except Exception:
        logger.exception("Could not read %s; starting from the built-in sample data", DATA_FILE)
        return
    for name, items in loaded.items():
        setattr(data_store, name, items)
    data_store.users, data_store.credentials, data_store.user_passwords = users, creds, state["user_passwords"]
    active_tokens.update(tokens)
    logger.info("Loaded saved state from %s", DATA_FILE)

load_state()

def create_access_token(user: User) -> str:
    """Create an opaque random token; nothing in it can be forged or edited by the client"""
    now = datetime.now()
    for k in [k for k, (_, exp) in active_tokens.items() if exp < now]:  # drop expired tokens so the dict cannot grow forever
        del active_tokens[k]
    token = secrets.token_urlsafe(32)
    active_tokens[_token_key(token)] = (user.email, datetime.now() + timedelta(hours=24))
    return token

def verify_token(token: str) -> Optional[User]:
    """Verify access token and return user"""
    entry = active_tokens.get(_token_key(token))
    if not entry:
        return None
    email, expires_at = entry
    if datetime.now() > expires_at:
        active_tokens.pop(_token_key(token), None)
        return None
    user = data_store.users.get(email)
    return user if user and user.is_active else None

# Authentication dependency
async def get_current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    """Get current authenticated user"""
    user = verify_token(credentials.credentials) if credentials else None
    if not user:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")

    return user

def require(permission: str):
    """Dependency: the logged-in user must hold this permission (see get_role_permissions)"""
    async def check(current_user: User = Depends(get_current_user)) -> User:
        if permission not in current_user.permissions:
            raise HTTPException(status_code=403, detail=f"Missing permission: {permission}")
        return current_user
    return check

# Optional authentication (allows unauthenticated access)
async def get_current_user_optional(credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Get current user but allow unauthenticated access"""
    if not credentials:
        return None
    
    return verify_token(credentials.credentials)

# API Routes

@app.get("/")
async def root():
    return {"message": "AI Cloud Cost Optimizer API", "version": "1.0.0"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now()}

# Authentication endpoints
LOGIN_MAX_FAILURES = int(os.getenv("LOGIN_MAX_FAILURES", "5"))
LOGIN_WINDOW_SECONDS = 60
failed_logins: Dict[str, List[float]] = {}  # "ip|email" -> times of recent failures (in memory, per process)
_DUMMY_HASH = data_store._hash_password("not-a-real-password")  # lets unknown emails cost the same time as known ones

def _recent_failures(key: str) -> List[float]:
    cutoff = time.monotonic() - LOGIN_WINDOW_SECONDS
    recent = [t for t in failed_logins.get(key, []) if t > cutoff]
    if recent:
        failed_logins[key] = recent
    else:
        failed_logins.pop(key, None)
    return recent

@app.post("/api/auth/login", response_model=Token)
async def login(user_login: UserLogin, request: Request):
    """Authenticate user and return token"""
    email = user_login.email.strip().lower()
    key = f"{request.client.host if request.client else '?'}|{email}"
    if len(_recent_failures(key)) >= LOGIN_MAX_FAILURES:
        raise HTTPException(status_code=429, detail="Too many failed sign-ins. Wait a minute and try again.", headers={"Retry-After": str(LOGIN_WINDOW_SECONDS)})
    user = data_store.users.get(email)
    stored_password = data_store.user_passwords.get(email) or _DUMMY_HASH
    password_ok = data_store._verify_password(user_login.password, stored_password)
    if not user or not password_ok:
        if len(failed_logins) > 10_000:  # forget stale keys so random emails cannot grow this forever
            for k in list(failed_logins):
                _recent_failures(k)
        failed_logins.setdefault(key, []).append(time.monotonic())
        raise HTTPException(status_code=401, detail="Invalid email or password")
    failed_logins.pop(key, None)
    
    if not user.is_active:
        raise HTTPException(status_code=401, detail="User account is disabled")
    
    # Update last login
    user.last_login_at = datetime.now()
    
    # Create token
    access_token = create_access_token(user)
    
    return Token(access_token=access_token, user=user)

@app.post("/api/auth/register", response_model=User)
async def register(user_create: UserCreate):
    """Register new user"""
    email = user_create.email.strip().lower()
    if email in data_store.users:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Self-registration is always "viewer"; an admin can raise the role via PUT /api/users/{id}
    new_user = User(
        id=f"user-{uuid.uuid4().hex[:8]}",
        email=email,
        name=user_create.name,
        role="viewer",
        permissions=get_role_permissions("viewer"),
        created_at=datetime.now(),
        is_active=True
    )
    
    # Store user and password
    data_store.users[new_user.email] = new_user
    data_store.user_passwords[new_user.email] = data_store._hash_password(user_create.password)
    
    return new_user

@app.get("/api/auth/me", response_model=User)
async def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """Get current user profile"""
    return current_user

@app.post("/api/auth/logout")
async def logout(credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Logout user and revoke the token server-side"""
    if credentials:
        active_tokens.pop(_token_key(credentials.credentials), None)
    return {"message": "Logged out successfully"}

ROLES = ["admin", "manager", "analyst", "viewer"]

def get_role_permissions(role: str) -> List[str]:
    """Get permissions for a role"""
    permissions_map = {
        "admin": [
            "view_dashboard", "view_inventory", "view_recommendations",
            "approve_optimizations", "execute_playbooks", "manage_settings",
            "manage_users", "view_audit_logs"
        ],
        "manager": [
            "view_dashboard", "view_inventory", "view_recommendations",
            "approve_optimizations", "execute_playbooks", "manage_settings",
            "view_audit_logs"
        ],
        "analyst": [
            "view_dashboard", "view_inventory", "view_recommendations",
            "approve_optimizations", "view_audit_logs"
        ],
        "viewer": [
            "view_dashboard", "view_inventory", "view_recommendations"
        ]
    }
    return permissions_map.get(role, [])

# Cloud Resources
@app.get("/api/resources", response_model=List[CloudResource])
async def get_resources(
    provider: Optional[str] = None,
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get cloud resources with optional filtering"""
    resources = data_store.resources
    
    if provider and provider != "all":
        resources = [r for r in resources if r.provider == provider]
    
    if status:
        resources = [r for r in resources if r.status == status]
    
    return resources

@app.post("/api/resources/sync")
async def sync_resources(
    provider: Optional[str] = None,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Synchronize resources from cloud providers"""
    provider = provider.lower() if provider else None
    if provider and provider not in PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    await asyncio.sleep(2)  # Simulate API call delay

    # Only AWS has mock discovery; other providers add nothing
    added = 0
    if provider in (None, "aws"):
        added = 1
        new_resource = CloudResource(
            id=f"i-{uuid.uuid4().hex[:16]}",
            name=f"auto-discovered-{random.randint(1000, 9999)}",
            type="ec2_instance",
            provider="aws",
            region="us-west-2",
            size="t3.micro",
            cost=round(random.uniform(15, 45), 2),
            utilization=round(random.uniform(20, 80), 1),
            status="running",
            tags=["auto-discovered"],
            created_at=datetime.now(),
            last_modified=datetime.now(),
            metadata={"instance_type": "t3.micro", "availability_zone": "us-west-2a"}
        )
        data_store.resources.append(new_resource)

    # Broadcast update to WebSocket clients
    await manager.broadcast({
        "type": "resource_sync_completed",
        "provider": provider or "all",
        "new_resources": added,
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": "Resource sync completed", "provider": provider, "resources_added": added}

# AI Recommendations
@app.get("/api/recommendations", response_model=List[AIRecommendation])
async def get_recommendations(
    priority: Optional[str] = None,
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get AI recommendations with optional filtering"""
    recommendations = data_store.recommendations
    
    if priority:
        recommendations = [r for r in recommendations if r.priority == priority]
    
    if category:
        recommendations = [r for r in recommendations if r.category == category]
    
    return sorted(recommendations, key=lambda x: x.created_at, reverse=True)

@app.post("/api/recommendations/generate")
async def generate_recommendations(
    current_user: User = Depends(require("approve_optimizations"))
):
    # Mock AI recommendation generation
    new_recommendation = AIRecommendation(
        id=f"rec-{datetime.now().timestamp()}",
        title="Scale Down Underutilized Instance",
        description="EC2 instance showing low utilization patterns",
        impact=125.50,
        confidence=94.0,
        priority="high",
        category="compute",
        resource_ids=["i-0x8f9a2b1c3d4e5f6g"],
        reasoning="Historical analysis shows consistent low utilization",
        risks=["Potential performance impact during traffic spikes"],
        estimated_time_hours=2.0,
        playbook_template="downsize-instance.yml",
        created_at=datetime.now()
    )
    
    data_store.recommendations.append(new_recommendation)
    
    # Broadcast new recommendation
    await manager.broadcast({
        "type": "new_recommendation",
        "recommendation": new_recommendation.model_dump(mode="json"),
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": "AI recommendations generated", "count": 1}

@app.post("/api/recommendations/{recommendation_id}/apply")
async def apply_recommendation(
    recommendation_id: str,
    current_user: User = Depends(require("execute_playbooks"))
):
    recommendation = next((r for r in data_store.recommendations if r.id == recommendation_id), None)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    if recommendation.status != "pending":
        raise HTTPException(status_code=409, detail=f"Recommendation is already {recommendation.status}")

    # Create execution record
    execution = PlaybookExecution(
        id=f"exec-{datetime.now().timestamp()}",
        playbook_id=recommendation.playbook_template,
        status="running",
        started_at=datetime.now(),
        resources_affected=recommendation.resource_ids,
        triggered_by="user",
        approved_by=current_user.email
    )
    
    data_store.executions.append(execution)
    
    # Update recommendation status
    recommendation.status = "applied"
    
    # Broadcast execution started
    await manager.broadcast({
        "type": "execution_started",
        "execution": execution.model_dump(mode="json"),
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": "Recommendation applied", "execution_id": execution.id}

# Playbook Executions
# The demo has no real runner: an execution is "completed" EXECUTION_SECONDS after it starts.
EXECUTION_SECONDS = float(os.getenv("EXECUTION_SECONDS", "5"))

def settle_executions() -> None:
    now = datetime.now()
    for e in data_store.executions:
        if e.status == "running" and e.started_at and (now - e.started_at).total_seconds() >= EXECUTION_SECONDS:
            e.status = "completed"
            e.completed_at = e.started_at + timedelta(seconds=EXECUTION_SECONDS)
            e.duration = round(EXECUTION_SECONDS)
            rec = next((r for r in data_store.recommendations
                        if r.playbook_template == e.playbook_id and r.resource_ids == e.resources_affected), None)
            e.actual_savings = rec.impact if rec else None

@app.get("/api/executions", response_model=List[PlaybookExecution])
async def get_executions(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get playbook executions with optional status filtering"""
    settle_executions()
    executions = data_store.executions
    
    if status:
        executions = [e for e in executions if e.status == status]
    
    return sorted(executions, key=lambda x: x.started_at or datetime.min, reverse=True)

@app.get("/api/executions/{execution_id}")
async def get_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get specific execution by ID"""
    settle_executions()
    execution = next((e for e in data_store.executions if e.id == execution_id), None)
    if not execution:
        raise HTTPException(status_code=404, detail="Execution not found")
    
    return execution

# Alerts
@app.get("/api/alerts", response_model=List[Alert])
async def get_alerts(
    severity: Optional[str] = None,
    resolved: Optional[bool] = None,
    current_user: User = Depends(get_current_user)
):
    """Get alerts with optional filtering"""
    alerts = data_store.alerts
    
    if severity:
        alerts = [a for a in alerts if a.severity == severity]
    
    if resolved is not None:
        if resolved:
            alerts = [a for a in alerts if a.resolved_at is not None]
        else:
            alerts = [a for a in alerts if a.resolved_at is None]
    
    return sorted(alerts, key=lambda x: x.created_at, reverse=True)

@app.post("/api/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(
    alert_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Acknowledge an alert"""
    alert = next((a for a in data_store.alerts if a.id == alert_id), None)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    alert.acknowledged_at = datetime.now()
    return {"message": "Alert acknowledged"}

@app.post("/api/alerts/{alert_id}/resolve")
async def resolve_alert(
    alert_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Resolve an alert"""
    alert = next((a for a in data_store.alerts if a.id == alert_id), None)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    alert.resolved_at = datetime.now()
    return {"message": "Alert resolved"}

# Analytics
@app.get("/api/analytics/cost-metrics")
async def get_cost_metrics(
    provider: Optional[str] = None,
    days: int = Query(30, ge=1, le=365),
    current_user: User = Depends(get_current_user)
):
    """Get cost metrics with optional provider filtering"""
    base_date = datetime.now() - timedelta(days=days)
    metrics = []
    
    for i in range(days):
        date = base_date + timedelta(days=i)
        
        if not provider or provider == "aws":
            metrics.append({
                "timestamp": date.isoformat(),
                "provider": "aws",
                "service": "EC2",
                "cost": round(850 + (i * 5) + (25 * (0.5 - abs(0.5 - (i % 10) / 10))), 2),
                "utilization": round(60 + (i % 20) + random.uniform(-5, 5), 1),
                "resource_count": 45 + (i % 3)
            })
            
        if not provider or provider == "azure":
            metrics.append({
                "timestamp": date.isoformat(),
                "provider": "azure", 
                "service": "Virtual Machines",
                "cost": round(650 + (i * 3) + (20 * (0.5 - abs(0.5 - (i % 8) / 8))), 2),
                "utilization": round(70 + (i % 15) + random.uniform(-3, 3), 1),
                "resource_count": 28 + (i % 2)
            })
            
        if not provider or provider == "gcp":
            metrics.append({
                "timestamp": date.isoformat(),
                "provider": "gcp",
                "service": "Compute Engine", 
                "cost": round(350 + (i * 2) + (15 * (0.4 - abs(0.4 - (i % 12) / 12))), 2),
                "utilization": round(75 + (i % 18) + random.uniform(-2, 2), 1),
                "resource_count": 18 + (i % 2)
            })
    
    return sorted(metrics, key=lambda x: x["timestamp"])

@app.get("/api/analytics/cost-breakdown")
async def get_cost_breakdown(
    provider: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get cost breakdown by service and resource type"""
    breakdown = []
    
    if not provider or provider == "aws":
        breakdown.extend([
            {"provider": "aws", "service": "EC2", "cost": 2834.50, "percentage": 45.2},
            {"provider": "aws", "service": "RDS", "cost": 1567.80, "percentage": 25.0},
            {"provider": "aws", "service": "S3", "cost": 892.30, "percentage": 14.2},
            {"provider": "aws", "service": "EBS", "cost": 675.40, "percentage": 10.8},
            {"provider": "aws", "service": "Other", "cost": 300.00, "percentage": 4.8}
        ])
    
    if not provider or provider == "azure":
        breakdown.extend([
            {"provider": "azure", "service": "Virtual Machines", "cost": 1950.00, "percentage": 52.1},
            {"provider": "azure", "service": "SQL Database", "cost": 890.50, "percentage": 23.8},
            {"provider": "azure", "service": "Storage", "cost": 560.20, "percentage": 15.0},
            {"provider": "azure", "service": "App Service", "cost": 340.30, "percentage": 9.1}
        ])
    
    if not provider or provider == "gcp":
        breakdown.extend([
            {"provider": "gcp", "service": "Compute Engine", "cost": 1250.75, "percentage": 48.5},
            {"provider": "gcp", "service": "Cloud Storage", "cost": 678.25, "percentage": 26.3},
            {"provider": "gcp", "service": "BigQuery", "cost": 425.50, "percentage": 16.5},
            {"provider": "gcp", "service": "Cloud SQL", "cost": 220.50, "percentage": 8.7}
        ])
    
    return breakdown

@app.get("/api/analytics/optimization-impact")
async def get_optimization_impact(current_user: User = Depends(get_current_user)):
    """Get optimization impact metrics"""
    return {
        "total_savings": 15672.50,
        "monthly_savings": 2834.20,
        "optimizations_completed": 147,
        "optimizations_pending": 23,
        "success_rate": 94.8,
        "top_categories": [
            {"category": "compute", "savings": 8234.50, "count": 67},
            {"category": "storage", "savings": 4521.30, "count": 45}, 
            {"category": "database", "savings": 2916.70, "count": 23},
            {"category": "network", "savings": 890.40, "count": 12}
        ]
    }

@app.get("/api/analytics/savings-forecast")
async def get_savings_forecast(
    months: int = Query(12, ge=1, le=60),
    current_user: User = Depends(get_current_user)
):
    """Get savings forecast for specified months"""
    forecast = []
    base_savings = 8923
    
    for i in range(months):
        month_savings = base_savings + (i * 150) + (500 * (0.3 + 0.7 * (i % 6) / 6))
        forecast.append({
            "month": i + 1,
            "projected_savings": round(month_savings, 2),
            "confidence": max(75, 95 - (i * 2))
        })
    
    return forecast

# Cloud Provider Management
@app.post("/api/providers/{provider}/connect")
async def connect_provider(
    provider: str,
    credentials: CloudCredentials,
    current_user: User = Depends(require("manage_settings"))
):
    """Connect to a cloud provider"""
    if provider not in PROVIDERS:
        raise HTTPException(status_code=400, detail="Unsupported provider")
    
    # Mock provider connection validation
    credentials.provider = provider
    data_store.credentials[provider] = credentials
    
    await manager.broadcast({
        "type": "provider_connected",
        "provider": provider,
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": f"Connected to {provider}", "status": "connected"}

@app.delete("/api/providers/{provider}/disconnect")
async def disconnect_provider(
    provider: str,
    current_user: User = Depends(require("manage_settings"))
):
    """Disconnect from a cloud provider"""
    if provider in data_store.credentials:
        del data_store.credentials[provider]
    
    await manager.broadcast({
        "type": "provider_disconnected",
        "provider": provider,
        "timestamp": datetime.now().isoformat()
    })
    
    return {"message": f"Disconnected from {provider}", "status": "disconnected"}

@app.get("/api/providers")
async def get_providers(current_user: User = Depends(get_current_user)):
    return {
        "connected_providers": list(data_store.credentials.keys()),
        "available_providers": PROVIDERS
    }

# Playbook Management
@app.get("/api/playbooks", response_model=List[AnsiblePlaybook])
async def get_playbooks(current_user: User = Depends(get_current_user)):
    """Get all Ansible playbooks"""
    return data_store.playbooks

@app.get("/api/playbooks/{playbook_id}", response_model=AnsiblePlaybook)
async def get_playbook(playbook_id: str, current_user: User = Depends(get_current_user)):
    """Get specific playbook by ID"""
    playbook = next((p for p in data_store.playbooks if p.id == playbook_id), None)
    if not playbook:
        raise HTTPException(status_code=404, detail="Playbook not found")
    return playbook

@app.post("/api/playbooks/generate")
async def generate_playbook(
    recommendation_id: str,
    current_user: User = Depends(require("approve_optimizations"))
):
    """Generate Ansible playbook for a recommendation"""
    recommendation = next((r for r in data_store.recommendations if r.id == recommendation_id), None)
    if not recommendation:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    
    # Mock playbook generation
    playbook_content = f"""---
- name: {recommendation.title}
  hosts: localhost
  gather_facts: no
  vars:
    resource_ids: {recommendation.resource_ids}
    estimated_savings: {recommendation.impact}
    
  tasks:
    - name: Execute optimization
      debug:
        msg: "Executing {recommendation.title}"
    
    - name: Log optimization
      uri:
        url: "http://localhost:8000/api/executions/log"
        method: POST
        body_format: json
        body:
          recommendation_id: "{recommendation.id}"
          status: "completed"
          savings: {recommendation.impact}
"""
    
    new_playbook = AnsiblePlaybook(
        id=f"pb-{uuid.uuid4().hex[:8]}",
        name=f"Generated: {recommendation.title}",
        description=f"Auto-generated playbook for {recommendation.title}",
        content=playbook_content,
        created_at=datetime.now(),
        updated_at=datetime.now(),
        created_by=current_user.email
    )
    
    data_store.playbooks.append(new_playbook)
    return {"message": "Playbook generated", "playbook_id": new_playbook.id, "content": playbook_content}

# Dashboard Overview Endpoint
@app.get("/api/dashboard/overview")
async def get_dashboard_overview(current_user: User = Depends(get_current_user)):
    """Get dashboard overview data"""
    settle_executions()
    total_cost = sum(r.cost for r in data_store.resources)
    total_resources = len(data_store.resources)
    pending_recommendations = len([r for r in data_store.recommendations if r.status == "pending"])
    running_executions = len([e for e in data_store.executions if e.status == "running"])
    
    # Calculate potential savings
    potential_savings = sum(r.impact for r in data_store.recommendations if r.status == "pending")
    
    # Share of identified monthly savings that has been applied (100 when there is nothing to apply)
    applied = sum(r.impact for r in data_store.recommendations if r.status != "pending")
    total_identified = applied + potential_savings
    optimization_score = round(100 * applied / total_identified, 1) if total_identified else 100.0

    # Resource breakdown by provider
    provider_breakdown = {}
    for resource in data_store.resources:
        if resource.provider not in provider_breakdown:
            provider_breakdown[resource.provider] = {"count": 0, "cost": 0, "utilization": 0}
        provider_breakdown[resource.provider]["count"] += 1
        provider_breakdown[resource.provider]["cost"] += resource.cost
        provider_breakdown[resource.provider]["utilization"] += resource.utilization
    for p in provider_breakdown.values():  # the running sum becomes the average
        p["utilization"] = round(p["utilization"] / p["count"], 1)
    
    return {
        "total_monthly_cost": round(total_cost, 2),
        "total_resources": total_resources,
        "pending_recommendations": pending_recommendations,
        "running_executions": running_executions,
        "potential_monthly_savings": round(potential_savings, 2),
        "optimization_score": optimization_score,
        "provider_breakdown": provider_breakdown,
        "recent_alerts": len([a for a in data_store.alerts if a.resolved_at is None])
    }

# User Management Endpoints
@app.get("/api/users", response_model=List[User])
async def get_users(current_user: User = Depends(get_current_user)):
    """Get all users (admin only)"""
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    
    return list(data_store.users.values())

@app.put("/api/users/{user_id}", response_model=User)
async def update_user(
    user_id: str,
    updates: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update user (admin only or own profile)"""
    if current_user.role != "admin" and current_user.id != user_id:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    # Find user by ID
    target_user = None
    for user in data_store.users.values():
        if user.id == user_id:
            target_user = user
            break
    
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    changes = updates.model_dump(exclude_unset=True)
    is_admin = current_user.role == "admin"
    if "role" in changes:
        if changes["role"] not in ROLES:
            raise HTTPException(status_code=422, detail=f"Role must be one of {ROLES}")
    # Admin-only fields are ignored for non-admins; an admin may not remove their own admin access
    if target_user.id == current_user.id and (changes.get("is_active") is False or changes.get("role", "admin") != "admin") and is_admin:
        raise HTTPException(status_code=400, detail="You cannot demote or deactivate your own admin account")

    if "name" in changes:
        target_user.name = changes["name"]
    if "role" in changes and is_admin:
        target_user.role = changes["role"]
        target_user.permissions = get_role_permissions(changes["role"])
    if "is_active" in changes and is_admin:
        target_user.is_active = changes["is_active"]

    return target_user

# WebSocket endpoint
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: Optional[str] = None):
    # Browsers cannot set headers on a WebSocket, so the token comes as ?token=
    if not token or not verify_token(token):
        await websocket.close(code=1008)
        return
    await manager.connect(websocket)
    try:
        # Send initial connection confirmation
        await websocket.send_text(json.dumps({
            "type": "connection_established",
            "timestamp": datetime.now().isoformat()
        }))
        
        while True:
            # Keep connection alive and handle incoming messages
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "heartbeat":
                await websocket.send_text(json.dumps({
                    "type": "heartbeat_ack",
                    "timestamp": datetime.now().isoformat()
                }))
                
    except (WebSocketDisconnect, ValueError, AttributeError):  # bad JSON or a non-object message
        pass
    finally:
        manager.disconnect(websocket)

# Background tasks
async def generate_periodic_alerts():
    """Background task to generate periodic cost alerts"""
    while True:
        await asyncio.sleep(300)  # Check every 5 minutes
        
        # Mock alert generation
        if len(data_store.resources) > 0:
            high_cost_resources = [r for r in data_store.resources if r.cost > 100 and r.utilization < 30]
            
            for resource in high_cost_resources[:1]:  # Limit to 1 alert per cycle
                alert = Alert(
                    id=f"alert-{datetime.now().timestamp()}",
                    type="underutilization",
                    severity="medium",
                    title="Underutilized Resource Detected",
                    message=f"Resource {resource.name} showing {resource.utilization}% utilization",
                    resource_id=resource.id,
                    created_at=datetime.now(),
                    metadata={"provider": resource.provider, "cost": resource.cost}
                )
                
                data_store.alerts.append(alert)
                
                await manager.broadcast({
                    "type": "alert_created",
                    "alert": alert.model_dump(mode="json"),
                    "timestamp": datetime.now().isoformat()
                })
                
                break

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=os.getenv("HOST", "127.0.0.1"), port=8000, reload=True)  # set HOST=0.0.0.0 to expose it on the network