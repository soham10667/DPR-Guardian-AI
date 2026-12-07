import os
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "DPR-Guardian AI"
    app_version: str = "1.0.0"
    mistral_api_key: str = os.getenv("MISTRAL_API_KEY", "")
    mistral_model: str = os.getenv("MISTRAL_MODEL", "mistral-small-latest")
    auth_secret: str = os.getenv("AUTH_SECRET", "dpr-guardian-nhai-hackathon-secret-2026")
    database_path: str = os.getenv("DATABASE_PATH", str(Path(__file__).resolve().parent.parent / "dpr_guardian.db"))
    upload_dir: str = os.getenv("UPLOAD_DIR", str(Path(__file__).resolve().parent.parent / "uploads"))

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
