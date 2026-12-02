from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from . import models
from .database import engine, SessionLocal
from .routers import users, churches, tithes, auth, reports

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Dizimos API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(churches.router, prefix="/churches", tags=["churches"])
app.include_router(tithes.router, prefix="/tithes", tags=["tithes"])
app.include_router(reports.router, prefix="/reports", tags=["reports"])

@app.get("/")
def read_root():
    return {"ok": True, "msg": "Dizimos backend running"}
