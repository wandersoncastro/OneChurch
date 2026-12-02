# Backend (FastAPI) for Dizimos
Run:
- Build: docker-compose up --build
- Dev: cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
Notes:
- DB: Postgres (see docker-compose.yml)
- Signatures: stored in ./signatures (mounted volume)
