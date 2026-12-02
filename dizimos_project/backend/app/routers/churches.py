from fastapi import APIRouter, HTTPException
from ..database import SessionLocal
from .. import models, schemas

router = APIRouter()

@router.post("/", response_model=schemas.ChurchOut)
def create_church(ch: schemas.ChurchCreate):
    db = SessionLocal()
    c = models.Church(name=ch.name, address=ch.address, leader_id=ch.leader_id)
    db.add(c); db.commit(); db.refresh(c)
    return c

@router.get("/", response_model=list[schemas.ChurchOut])
def list_churches():
    db = SessionLocal()
    return db.query(models.Church).all()
