FROM python:3.11-slim-bookworm

# System dependencies
RUN apt-get update && apt-get install -y \
    # ExifTool
    libimage-exiftool-perl \
    # Tesseract OCR
    tesseract-ocr \
    tesseract-ocr-eng \
    # FFmpeg
    ffmpeg \
    # Image libraries
    libmagic1 \
    libpq-dev \
    # Build tools
    gcc \
    g++ \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies
COPY pyproject.toml ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir .

# Copy application code
COPY . .

# Create required directories
RUN mkdir -p /tmp/uploads /data/known_hashes ./storage

# Run as non-root: this process handles untrusted uploads and evidence
# files, so a container-escape or path-traversal bug shouldn't also hand
# the attacker root inside the container.
RUN useradd --create-home --uid 1000 acpia \
    && chown -R acpia:acpia /app /tmp/uploads /data
USER veritas

ENV PORT=47802
EXPOSE 47802

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3     CMD curl -fsS http://localhost:${PORT}/health || exit 1

# Render/Fly/HF inject $PORT; shell form expands it. Proxy headers let
# uvicorn trust the platform's TLS-terminating proxy (wss:// links, etc).
CMD ["sh", "-c", "exec python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
