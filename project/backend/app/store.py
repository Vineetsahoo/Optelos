from typing import List, Dict
import hashlib, secrets

from app.models import CloudCredentials, CloudResource, AIRecommendation, PlaybookExecution, Alert, User, AnsiblePlaybook
from app.fixtures import SampleData

# In-memory storage (replace with database in production)
class DataStore(SampleData):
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
    

data_store = DataStore()
