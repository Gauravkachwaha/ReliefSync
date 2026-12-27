from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from routes.cache import verify_service_key
from services import rag_service as rag_module


router = APIRouter(
    prefix="/internal/rag",
    tags=["Guideline Retrieval"],
)


class RetrieveRequest(BaseModel):
    query: str = Field(min_length=3, max_length=1000)
    top_k: int = Field(default=4, ge=1, le=8)


@router.post("/retrieve", dependencies=[Depends(verify_service_key)])
def retrieve_guidelines(payload: RetrieveRequest):
    service = rag_module.rag_service

    if not service.enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Guideline retrieval is disabled",
        )

    try:
        chunks = service.retrieve(payload.query, payload.top_k)
    except Exception as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Guideline retrieval is temporarily unavailable",
        ) from error

    return {"chunks": chunks}
