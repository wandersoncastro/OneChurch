from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import Optional

class UserCreate(BaseModel):
    name: Optional[str]
    cpf: str
    phone: Optional[str]
    birth_date: Optional[date]
    role: Optional[str]
    password: Optional[str]

class UserOut(BaseModel):
    id: int
    name: Optional[str]
    cpf: str
    phone: Optional[str]
    birth_date: Optional[date]
    role: Optional[str]
    signature_image: Optional[str]
    class Config:
        orm_mode = True

class ChurchCreate(BaseModel):
    name: str
    address: Optional[str]
    leader_id: Optional[int]

class ChurchOut(BaseModel):
    id: int
    name: str
    address: Optional[str]
    leader_id: Optional[int]
    class Config:
        orm_mode = True

class TitheCreate(BaseModel):
    user_id: int
    church_id: int
    amount: float

class TitheOut(BaseModel):
    id: int
    user_id: int
    church_id: int
    amount: float
    created_at: datetime
    class Config:
        orm_mode = True
