from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routers import auth, projects, entities, findings
from app.routers.auth import seed_default_engineer


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_default_engineer()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Agentic AI-Powered Cross-Document Intelligence and Digital Twin Framework for Highway DPR Validation",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(entities.router)
app.include_router(findings.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "mistral_configured": bool(settings.mistral_api_key),
    }
