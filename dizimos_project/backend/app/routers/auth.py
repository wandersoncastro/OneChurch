from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from ..database import SessionLocal
from .. import models, utils
from datetime import timedelta, datetime
from jose import jwt

router = APIRouter()

SECRET = "CHANGE_ME_IN_PRODUCTION"
ALGORITHM="HS256"

def authenticate(db, cpf, password):
    user = db.query(models.User).filter(models.User.cpf==cpf).first()
    if user and user.password_hash and utils.verify_password(password, user.password_hash):
        return user
    return None

@router.post("/token")
def login(form_data: OAuth2PasswordRequestForm = Depends()):
    db = SessionLocal()
    user = authenticate(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    to_encode = {"sub": str(user.id), "role": user.role}
    token = jwt.encode(to_encode, SECRET, algorithm=ALGORITHM)
    return {"access_token": token, "token_type":"bearer"}
