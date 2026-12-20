# Single-container HumCheck deployment (FastAPI + compiled React UI)
# Works on Hugging Face Spaces (port 7860), Render ($PORT), or Docker locally (port 8000).
FROM python:3.11-slim

WORKDIR /app

# System audio libs for soundfile / librosa
RUN apt-get update && apt-get install -y --no-install-recommends \
    libsndfile1 \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY frontend/dist /app/frontend/dist

WORKDIR /app/backend
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}"]
