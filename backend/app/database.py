import sqlite3
import json
from contextlib import contextmanager
from datetime import datetime, timezone
from app.config import settings


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(settings.database_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                highway_code TEXT NOT NULL,
                corridor TEXT DEFAULT '',
                state TEXT DEFAULT '',
                total_length_km REAL DEFAULT 0.0,
                description TEXT DEFAULT '',
                status TEXT DEFAULT 'created',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL,
                filename TEXT NOT NULL,
                doc_type TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_size INTEGER DEFAULT 0,
                page_count INTEGER DEFAULT 0,
                status TEXT DEFAULT 'uploaded',
                ocr_used INTEGER DEFAULT 0,
                error_message TEXT DEFAULT '',
                summary_json TEXT DEFAULT '{}',
                uploaded_at TEXT NOT NULL,
                processed_at TEXT DEFAULT '',
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS extracted_entities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL,
                document_id INTEGER NOT NULL,
                entity_type TEXT NOT NULL,
                name TEXT NOT NULL,
                identifier TEXT DEFAULT '',
                attributes_json TEXT DEFAULT '{}',
                source_doc TEXT NOT NULL,
                page_number INTEGER DEFAULT 0,
                table_name TEXT DEFAULT '',
                sheet_name TEXT DEFAULT '',
                cell_ref TEXT DEFAULT '',
                raw_text TEXT DEFAULT '',
                confidence REAL DEFAULT 0.9,
                uncertainty_flag INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
                FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS discrepancies (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                finding_code TEXT NOT NULL,
                project_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                risk_score REAL NOT NULL,
                confidence REAL NOT NULL,
                affected_component TEXT NOT NULL,
                original_value TEXT DEFAULT '',
                compared_value TEXT DEFAULT '',
                source_documents_json TEXT DEFAULT '[]',
                evidence_refs_json TEXT DEFAULT '[]',
                explanation TEXT DEFAULT '',
                suggested_action TEXT DEFAULT '',
                investigation_status TEXT DEFAULT 'pending',
                investigation_trace_json TEXT DEFAULT '[]',
                detected_by_agent TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS review_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                discrepancy_id INTEGER NOT NULL,
                project_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                reviewer_name TEXT DEFAULT 'Chief Highway Engineer',
                comment TEXT DEFAULT '',
                previous_status TEXT DEFAULT '',
                new_status TEXT DEFAULT '',
                edited_fields_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (discrepancy_id) REFERENCES discrepancies(id) ON DELETE CASCADE,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS agent_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL,
                agent_name TEXT NOT NULL,
                step_status TEXT NOT NULL,
                message TEXT NOT NULL,
                metadata_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS knowledge_graphs (
                project_id INTEGER PRIMARY KEY,
                graph_json TEXT NOT NULL,
                stats_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS saved_scenarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                contingency_pct REAL DEFAULT 5.0,
                escalation_pct REAL DEFAULT 0.0,
                adjustments_json TEXT DEFAULT '[]',
                result_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS audit_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL,
                version INTEGER NOT NULL,
                title TEXT NOT NULL,
                pdf_path TEXT NOT NULL,
                summary_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                organisation TEXT DEFAULT '',
                designation TEXT DEFAULT '',
                role TEXT NOT NULL DEFAULT 'Engineer',
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );
            """
        )


def parse_json_field(val: str, default):
    if not val:
        return default
    try:
        return json.loads(val)
    except Exception:
        return default
