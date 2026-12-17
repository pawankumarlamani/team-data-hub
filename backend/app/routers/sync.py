import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth import require_own_team_or_admin
from app.config import settings
from app.database import get_db
from app.models import Team
from app.pipeline.fetchers import (
    fetch_github_repo,
    fetch_hn_mentions,
    fetch_pypi_downloads,
)
from app.pipeline.processor import process_raw_ingestion
from app.pipeline.storage import save_raw_ingestion

router = APIRouter(prefix="/api/sync", tags=["sync"])


async def run_sync_for_team(db: Session, team: Team) -> dict:
    results = {"github": None, "pypi": None, "hackernews": None}

    if team.tracked_repo:
        github_data = await fetch_github_repo(team.tracked_repo)
        ingestion = save_raw_ingestion(
            db, "github", team.id, "success" if "error" not in github_data else "error", github_data
        )
        if "error" not in github_data:
            process_raw_ingestion(db, ingestion)
        results["github"] = {"status": ingestion.status, "raw_id": str(ingestion.id)}

    if team.tracked_package:
        pypi_data = await fetch_pypi_downloads(team.tracked_package)
        ingestion = save_raw_ingestion(
            db, "pypi", team.id, "success" if "error" not in pypi_data else "error", pypi_data
        )
        if "error" not in pypi_data:
            process_raw_ingestion(db, ingestion)
        results["pypi"] = {"status": ingestion.status, "raw_id": str(ingestion.id)}

    if team.tracked_keyword:
        hn_data = await fetch_hn_mentions(team.tracked_keyword)
        ingestion = save_raw_ingestion(
            db, "hackernews", team.id, "success" if "error" not in hn_data else "error", hn_data
        )
        if "error" not in hn_data:
            process_raw_ingestion(db, ingestion)
        results["hackernews"] = {"status": ingestion.status, "raw_id": str(ingestion.id)}

    return results


@router.post("/team/{team_id}")
async def sync_team(
    team_id: uuid.UUID,
    user=Depends(require_own_team_or_admin),
    db: Session = Depends(get_db),
):
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    if user.role == "Admin" and team.org_id != user.org_id:
        raise HTTPException(status_code=403, detail="Team not in your organisation")

    results = await run_sync_for_team(db, team)
    return {"team_id": str(team_id), "results": results}


@router.post("/scheduled")
async def scheduled_sync(
    request: Request,
    x_sync_secret: str | None = Header(None, alias="X-Sync-Secret"),
    db: Session = Depends(get_db),
):
    if not settings.sync_cron_secret:
        raise HTTPException(status_code=503, detail="Sync cron secret not configured")

    if x_sync_secret != settings.sync_cron_secret:
        raise HTTPException(status_code=401, detail="Invalid sync secret")

    body = await request.json()
    team_id = body.get("team_id")

    if not team_id:
        teams = db.query(Team).all()
    else:
        team = db.query(Team).filter(Team.id == uuid.UUID(team_id)).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")
        teams = [team]

    all_results = {}
    for team in teams:
        all_results[str(team.id)] = await run_sync_for_team(db, team)

    return {"synced_teams": len(teams), "results": all_results}
