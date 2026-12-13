FROM python:3.11-slim

# Default to full requirements (for 16 GB free Hugging Face Spaces Docker).
# Override with --build-arg REQUIREMENTS_FILE=requirements-lite.txt for 512 MB hosts.
ARG REQUIREMENTS_FILE=requirements.txt

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Non-root user compatible with Hugging Face Spaces (UID 1000)
RUN useradd -m -u 1000 user
WORKDIR /app

COPY ${REQUIREMENTS_FILE} ./requirements.txt
RUN pip install --upgrade pip && pip install --no-cache-dir -r requirements.txt

COPY --chown=user:user . .

USER user
ENV HOME=/home/user

EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}"]
