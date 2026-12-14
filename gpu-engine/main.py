
import os
import uuid
import json
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from typing import Literal

import asyncpg
import httpx
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


APP_NAME = "LUCIFERUS X GPU ENGINE"
APP_VERSION = "1.0.0"

DATABASE_URL = os.getenv("DATABASE_URL", "")
COMFYUI_URL = os.getenv("COMFYUI_URL", "").rstrip("/")
COMFYUI_API_KEY = os.getenv("COMFYUI_API_KEY", "")
LUCIFERUS_API_KEY = os.getenv("LUCIFERUS_API_KEY", "")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000"
    ).split(",")
    if origin.strip()
]

security = HTTPBearer()
database_pool = None
http_client = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global database_pool, http_client

    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is required.")

    if not COMFYUI_URL:
        raise RuntimeError("COMFYUI_URL is required.")

    if not LUCIFERUS_API_KEY:
        raise RuntimeError("LUCIFERUS_API_KEY is required.")

    database_pool = await asyncpg.create_pool(
        DATABASE_URL,
        min_size=2,
        max_size=10,
        command_timeout=30
    )

    http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(180.0, connect=15.0)
    )

    async with database_pool.acquire() as connection:
        await connection.execute("""
            CREATE TABLE IF NOT EXISTS generation_jobs (
                id UUID PRIMARY KEY,
                kind TEXT NOT NULL,
                status TEXT NOT NULL,
                prompt_id TEXT,
                workflow JSONB NOT NULL,
                metadata JSONB NOT NULL DEFAULT '{}',
                result JSONB,
                error TEXT,
                created_at TIMESTAMPTZ NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL
            )
        """)

        await connection.execute("""
            CREATE INDEX IF NOT EXISTS
            generation_jobs_created_at_idx
            ON generation_jobs(created_at DESC)
        """)

    yield

    if http_client:
        await http_client.aclose()

    if database_pool:
        await database_pool.close()


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="Image and video generation orchestration service.",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"]
)


def authorize(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials.credentials != LUCIFERUS_API_KEY:
        raise HTTPException(
            status_code=401,
            detail="Invalid LUCIFERUS API key."
        )

    return True


class GenerationRequest(BaseModel):
    kind: Literal["image", "video"]
    workflow: dict = Field(min_length=1)
    metadata: dict = Field(default_factory=dict)


def utc_now():
    return datetime.now(timezone.utc)


def comfy_headers():
    headers = {"Content-Type": "application/json"}

    if COMFYUI_API_KEY:
        headers["Authorization"] = f"Bearer {COMFYUI_API_KEY}"

    return headers


@app.get("/")
async def root():
    return {
        "name": APP_NAME,
        "version": APP_VERSION,
        "status": "ONLINE",
        "capabilities": ["image", "video"],
        "service": "generation-orchestrator"
    }


@app.get("/health")
async def health():
    database_status = "UNKNOWN"
    gpu_status = "UNKNOWN"

    try:
        async with database_pool.acquire() as connection:
            await connection.fetchval("SELECT 1")
        database_status = "CONNECTED"
    except Exception:
        database_status = "UNAVAILABLE"

    try:
        response = await http_client.get(
            f"{COMFYUI_URL}/system_stats",
            headers=comfy_headers()
        )
        gpu_status = (
            "CONNECTED" if response.is_success else "UNAVAILABLE"
        )
    except Exception:
        gpu_status = "UNAVAILABLE"

    return {
        "service": APP_NAME,
        "database": database_status,
        "gpu_engine": gpu_status,
        "ready": (
            database_status == "CONNECTED"
            and gpu_status == "CONNECTED"
        )
    }


@app.post("/v1/jobs", status_code=202)
async def create_job(
    request: GenerationRequest,
    authorized: bool = Depends(authorize)
):
    if not request.workflow:
        raise HTTPException(
            status_code=400,
            detail="A workflow is required."
        )

    if len(json.dumps(request.workflow)) > 2_000_000:
        raise HTTPException(
            status_code=413,
            detail="Workflow exceeds the size limit."
        )

    job_id = uuid.uuid4()
    now = utc_now()

    async with database_pool.acquire() as connection:
        await connection.execute(
            """
            INSERT INTO generation_jobs (
                id, kind, status, workflow, metadata,
                created_at, updated_at
            )
            VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $6)
            """,
            job_id,
            request.kind,
            "SUBMITTING",
            json.dumps(request.workflow),
            json.dumps(request.metadata),
            now
        )

    try:
        response = await http_client.post(
            f"{COMFYUI_URL}/prompt",
            headers=comfy_headers(),
            json={
                "prompt": request.workflow,
                "client_id": str(job_id)
            }
        )

        if not response.is_success:
            raise HTTPException(
                status_code=502,
                detail="GPU engine rejected the workflow."
            )

        result = response.json()
        prompt_id = result.get("prompt_id")

        if not prompt_id:
            raise HTTPException(
                status_code=502,
                detail="GPU engine did not return a prompt ID."
            )

        async with database_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE generation_jobs
                SET status = $2,
                    prompt_id = $3,
                    updated_at = $4
                WHERE id = $1
                """,
                job_id,
                "QUEUED",
                prompt_id,
                utc_now()
            )

        return {
            "success": True,
            "job_id": str(job_id),
            "prompt_id": prompt_id,
            "kind": request.kind,
            "status": "QUEUED"
        }

    except HTTPException as error:
        async with database_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE generation_jobs
                SET status = $2,
                    error = $3,
                    updated_at = $4
                WHERE id = $1
                """,
                job_id,
                "FAILED",
                str(error.detail),
                utc_now()
            )
        raise

    except Exception as error:
        async with database_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE generation_jobs
                SET status = $2,
                    error = $3,
                    updated_at = $4
                WHERE id = $1
                """,
                job_id,
                "FAILED",
                str(error)[:1000],
                utc_now()
            )

        raise HTTPException(
            status_code=502,
            detail="Generation submission failed."
        )


@app.get("/v1/jobs/{job_id}")
async def get_job(
    job_id: uuid.UUID,
    authorized: bool = Depends(authorize)
):
    async with database_pool.acquire() as connection:
        job = await connection.fetchrow(
            """
            SELECT id, kind, status, prompt_id,
                   metadata, result, error,
                   created_at, updated_at
            FROM generation_jobs
            WHERE id = $1
            """,
            job_id
        )

    if not job:
        raise HTTPException(
            status_code=404,
            detail="Generation job not found."
        )

    data = dict(job)
    prompt_id = data["prompt_id"]

    if prompt_id and data["status"] not in [
        "COMPLETED", "FAILED"
    ]:
        try:
            response = await http_client.get(
                f"{COMFYUI_URL}/history/{prompt_id}",
                headers=comfy_headers()
            )

            if response.is_success:
                history = response.json()
                entry = history.get(prompt_id)

                if entry:
                    outputs = entry.get("outputs", {})
                    status_info = entry.get("status", {})
                    completed = status_info.get("completed", False)

                    new_status = (
                        "COMPLETED" if completed else "RUNNING"
                    )

                    async with database_pool.acquire() as connection:
                        await connection.execute(
                            """
                            UPDATE generation_jobs
                            SET status = $2,
                                result = $3::jsonb,
                                updated_at = $4
                            WHERE id = $1
                            """,
                            job_id,
                            new_status,
                            json.dumps(outputs),
                            utc_now()
                        )

                    data["status"] = new_status
                    data["result"] = outputs

        except Exception:
            pass

    return {
        "job_id": str(data["id"]),
        "kind": data["kind"],
        "status": data["status"],
        "prompt_id": data["prompt_id"],
        "metadata": data["metadata"],
        "result": data["result"],
        "error": data["error"],
        "created_at": data["created_at"].isoformat(),
        "updated_at": data["updated_at"].isoformat()
    }


@app.get("/v1/jobs")
async def list_jobs(
    limit: int = 20,
    authorized: bool = Depends(authorize)
):
    limit = max(1, min(limit, 100))

    async with database_pool.acquire() as connection:
        jobs = await connection.fetch(
            """
            SELECT id, kind, status, prompt_id,
                   created_at, updated_at
            FROM generation_jobs
            ORDER BY created_at DESC
            LIMIT $1
            """,
            limit
        )

    return {
        "jobs": [
            {
                "job_id": str(job["id"]),
                "kind": job["kind"],
                "status": job["status"],
                "prompt_id": job["prompt_id"],
                "created_at": job["created_at"].isoformat(),
                "updated_at": job["updated_at"].isoformat()
            }
            for job in jobs
        ]
    }
