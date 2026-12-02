from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from ..database import SessionLocal
from .. import models
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A5, landscape
import os
from num2words import num2words

router = APIRouter()

@router.get("/tithe/{tithe_id}")
def tithe_report(tithe_id: int):
    db = SessionLocal()
    t = db.query(models.Tithe).get(tithe_id)
    if not t:
        raise HTTPException(status_code=404, detail="Tithe not found")
    # Prepare PDF
    os.makedirs("reports", exist_ok=True)
    filename = f"reports/tithe_{t.id}.pdf"
    c = canvas.Canvas(filename, pagesize=A5)
    c.setFont("Helvetica", 10)
    c.drawString(30, 400, f"Comprovante de Dízimo - ID: {t.id}")
    c.drawString(30, 380, f"Nome: {t.user.name or ''}")
    c.drawString(30, 360, f"Igreja: {t.church.name or ''}")
    c.drawString(30, 340, f"Data: {t.created_at.strftime('%Y-%m-%d %H:%M:%S')}")
    c.drawString(30, 320, f"Valor (num): R$ {float(t.amount):.2f}")
    try:
        val_extenso = num2words(float(t.amount), lang='pt_BR').capitalize()
    except Exception:
        val_extenso = str(t.amount)
    c.drawString(30, 300, f"Valor por extenso: {val_extenso}")
    # signature
    sig_path = t.user.signature_image if t.user.signature_image else None
    if sig_path and os.path.exists(sig_path):
        c.drawImage(sig_path, 30, 200, width=150, preserveAspectRatio=True, mask='auto')
        c.drawString(30, 190, "Assinatura do Tesoureiro")
    c.showPage()
    c.save()
    return FileResponse(filename, media_type='application/pdf', filename=os.path.basename(filename))
