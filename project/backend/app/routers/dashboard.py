from fastapi import APIRouter, Depends
import logging
from app.models import User
from app.auth import get_current_user
from app import repo
from app.routers.executions import settle_executions

logger = logging.getLogger(__name__)

router = APIRouter()

# Dashboard Overview Endpoint
@router.get("/api/dashboard/overview")
async def get_dashboard_overview(current_user: User = Depends(get_current_user)):
    """Get dashboard overview data"""
    settle_executions(current_user.org_id)
    resources, recommendations = repo.list_resources(current_user.org_id), repo.list_recommendations(current_user.org_id)
    total_cost = sum(r.cost for r in resources)
    total_resources = len(resources)
    pending_recommendations = len([r for r in recommendations if r.status == "pending"])
    running_executions = len(repo.list_executions(current_user.org_id, "running"))
    # Calculate potential savings
    potential_savings = sum(r.impact for r in recommendations if r.status == "pending")
    # Share of identified monthly savings that has been applied (100 when there is nothing to apply)
    applied = sum(r.impact for r in recommendations if r.status != "pending")
    total_identified = applied + potential_savings
    optimization_score = round(100 * applied / total_identified, 1) if total_identified else 100.0
    # Resource breakdown by provider
    provider_breakdown = {}
    for resource in resources:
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
        "recent_alerts": len([a for a in repo.list_alerts(current_user.org_id) if a.resolved_at is None])
    }
