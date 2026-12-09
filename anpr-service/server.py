"""SAAED ANPR engine — on-premise HTTP service.

POST /upload  (multipart field "upload", Bearer token)  ->
  {"results": [{"plate": "DXB K 12345", "score": 0.93, "country": "UAE", "emirate": "DXB", "code": "K",
                "number": "12345", "category": "private", "box": [x1, y1, x2, y2], "raw": "..."}],
   "engine": "saaed-anpr", "version": "...", "ms": 412}
GET /health -> {"ok": true}

Run:  .venv\\Scripts\\python -m uvicorn server:app --host 0.0.0.0 --port 8600
Token: environment variable ANPR_TOKEN (required in production).
"""
import os
import threading
import time

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile

from engine import Engine

VERSION = '2.4'
TOKEN = os.environ.get('ANPR_TOKEN', '')
MAX_BYTES = 8 * 1024 * 1024

app = FastAPI(title='SAAED ANPR', version=VERSION, docs_url=None, redoc_url=None)
_engine = Engine()
_lock = threading.Lock()  # the ONNX sessions are shared; keep reads serial per process


@app.get('/health')
def health():
    return {'ok': True, 'engine': 'saaed-anpr', 'version': VERSION, 'model': _engine.model_version, 'emirate_model': bool(_engine.emclf), 'learned_designs': len(_engine.memory)}


@app.post('/upload')
async def upload(upload: UploadFile = File(...), authorization: str = Header(default='')):
    if TOKEN and authorization != f'Bearer {TOKEN}':
        raise HTTPException(401, 'invalid token')
    data = await upload.read()
    if not data or len(data) > MAX_BYTES:
        raise HTTPException(422, 'image missing or larger than 8 MB')
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(422, 'not a readable image')
    t0 = time.time()
    with _lock:
        p = _engine.read(img)
    ms = int((time.time() - t0) * 1000)
    if not p:
        return {'results': [], 'engine': 'saaed-anpr', 'version': VERSION, 'ms': ms}
    plate = ' '.join(x for x in [p.emirate or p.country, p.code, p.number] if x)
    return {'results': [{
        'plate': plate, 'score': round(p.confidence / 100 if p.confidence > 1 else p.confidence, 4),
        'country': p.country, 'emirate': p.emirate, 'code': p.code, 'number': p.number, 'category': p.category, 'emirate_certain': p.emirate_certain,
        'box': [int(v) for v in p.box] if p.box else [], 'raw': p.text,
    }], 'engine': 'saaed-anpr', 'version': VERSION, 'ms': ms}


@app.post('/learn')
async def learn(upload: UploadFile = File(...), emirate: str = Form(...), code: str = Form(''), number: str = Form(...),
                sha256: str = Form(''), authorization: str = Header(default='')):
    """A person confirmed or corrected this plate in the SAAED system: learn from it immediately."""
    if TOKEN and authorization != f'Bearer {TOKEN}':
        raise HTTPException(401, 'invalid token')
    if emirate not in ('AD', 'DXB', 'SHJ', 'AJM', 'RAK', 'FUJ', 'UAQ') or not number.isdigit() or len(code) > 2 or not code.isalnum() and code:
        raise HTTPException(422, 'invalid label')
    data = await upload.read()
    if not data or len(data) > MAX_BYTES:
        raise HTTPException(422, 'image missing or larger than 8 MB')
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(422, 'not a readable image')
    import hashlib
    key = sha256 or hashlib.sha256(data).hexdigest()
    with _lock:
        n = _engine.learn(img, emirate, code.upper(), number, key)
    return {'ok': True, 'learned_designs': n}
