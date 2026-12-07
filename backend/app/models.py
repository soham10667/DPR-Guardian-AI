from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2)
    highway_code: str = Field(..., min_length=2)
    corridor: str = ""
    state: str = ""
    total_length_km: float = 0.0
    description: str = ""


class ProjectOut(BaseModel):
    id: int
    name: str
    highway_code: str
    corridor: str
    state: str
    total_length_km: float
    description: str
    status: str
    created_at: str
    updated_at: str
    document_count: int = 0
    processed_count: int = 0
    discrepancy_count: int = 0
    critical_high_count: int = 0


class DocumentOut(BaseModel):
    id: int
    project_id: int
    filename: str
    doc_type: str
    file_size: int
    page_count: int
    status: str
    ocr_used: bool
    error_message: str
    summary: Dict[str, Any] = {}
    uploaded_at: str
    processed_at: str


class EntityOut(BaseModel):
    id: int
    project_id: int
    document_id: int
    entity_type: str
    name: str
    identifier: str
    attributes: Dict[str, Any] = {}
    source_doc: str
    page_number: int
    table_name: str
    sheet_name: str
    cell_ref: str
    raw_text: str
    confidence: float
    uncertainty_flag: bool
    created_at: str


class DiscrepancyOut(BaseModel):
    id: int
    finding_code: str
    project_id: int
    title: str
    description: str
    category: str
    severity: str
    risk_score: float
    confidence: float
    affected_component: str
    original_value: str
    compared_value: str
    source_documents: List[str] = []
    evidence_refs: List[Dict[str, Any]] = []
    explanation: str
    suggested_action: str
    investigation_status: str
    investigation_trace: List[Dict[str, Any]] = []
    detected_by_agent: str
    created_at: str
    updated_at: str


class ReviewActionRequest(BaseModel):
    action: str = Field(..., pattern="^(accept|reject|edit|resolve|investigate|comment|escalate)$")
    reviewer_name: str = "Chief Highway Engineer"
    comment: str = ""
    edited_fields: Dict[str, Any] = {}


class WhatIfAdjustment(BaseModel):
    boq_item_id: int
    new_quantity: Optional[float] = None
    new_rate: Optional[float] = None


class WhatIfRequest(BaseModel):
    adjustments: List[WhatIfAdjustment]
    contingency_pct: float = 5.0
    escalation_pct: float = 0.0
