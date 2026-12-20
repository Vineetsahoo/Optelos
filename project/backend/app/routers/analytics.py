from fastapi import APIRouter, Depends, Query
from typing import Optional
from datetime import datetime, timedelta
import logging, random

from app.models import User
from app.auth import get_current_user
logger = logging.getLogger(__name__)

router = APIRouter()

# Analytics
@router.get("/api/analytics/cost-metrics")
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

@router.get("/api/analytics/cost-breakdown")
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

@router.get("/api/analytics/optimization-impact")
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

@router.get("/api/analytics/savings-forecast")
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

