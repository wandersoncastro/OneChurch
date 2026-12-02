from fastapi import APIRouter, HTTPException
from ..database import SessionLocal
from .. import models, schemas
from decimal import Decimal

router = APIRouter()

@router.post("/", response_model=schemas.TitheOut)
def create_tithe(t: schemas.TitheCreate):
    db = SessionLocal()
    user = db.query(models.User).get(t.user_id)
    church = db.query(models.Church).get(t.church_id)
    if not user or not church:
        raise HTTPException(status_code=400, detail="Invalid user or church")
    tithe = models.Tithe(user_id=t.user_id, church_id=t.church_id, amount=Decimal(f"{t.amount:.2f}"))
    db.add(tithe); db.commit(); db.refresh(tithe)
    return tithe

@router.get("/", response_model=list[schemas.TitheOut])
def list_tithes():
    db = SessionLocal()
    return db.query(models.Tithe).all()
