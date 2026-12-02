from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from ..database import SessionLocal
from .. import models, schemas, utils
from sqlalchemy.orm import Session
from fastapi import status
import shutil, os

router = APIRouter()

@router.post("/", response_model=schemas.UserOut)
def create_user(user: schemas.UserCreate):
    db = SessionLocal()
    if db.query(models.User).filter(models.User.cpf==user.cpf).first():
        raise HTTPException(status_code=400, detail="CPF already exists")
    u = models.User(
        name=user.name, cpf=user.cpf, phone=user.phone, birth_date=user.birth_date, role=user.role
    )
    if user.password:
        u.password_hash = utils.hash_password(user.password)
    db.add(u); db.commit(); db.refresh(u)
    return u

@router.get("/", response_model=list[schemas.UserOut])
def list_users():
    db = SessionLocal()
    return db.query(models.User).all()

@router.post("/{user_id}/signature")
def upload_signature(user_id: int, file: UploadFile = File(...)):
    db = SessionLocal()
    user = db.query(models.User).get(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    os.makedirs("signatures", exist_ok=True)
    path = os.path.join("signatures", f"sig_{user_id}_{file.filename}")
    with open(path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    user.signature_image = path
    db.add(user); db.commit()
    return {"path": path}
