from typing import List

PROVIDERS = ["aws", "azure", "gcp", "digitalocean"]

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

