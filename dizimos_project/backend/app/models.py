from sqlalchemy import Column, Integer, String, Date, Numeric, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from .database import Base
from datetime import datetime

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=True)
    cpf = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=True)
    birth_date = Column(Date, nullable=True)
    role = Column(String, nullable=True)  # e.g. 'member', 'treasurer'
    password_hash = Column(String, nullable=True)
    signature_image = Column(String, nullable=True)  # path to signature image

class Church(Base):
    __tablename__ = "churches"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    address = Column(String, nullable=True)
    leader_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    leader = relationship("User")

class Tithe(Base):
    __tablename__ = "tithes"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    church_id = Column(Integer, ForeignKey("churches.id"), nullable=False)
    amount = Column(Numeric(12,2), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    user = relationship("User")
    church = relationship("Church")
