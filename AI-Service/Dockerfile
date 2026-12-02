FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    # Model weights download here on first use; mount a volume to keep them.
    HF_HOME=/models

WORKDIR /app

# CPU-only torch keeps the image far smaller than the default CUDA wheel.
COPY requirements.txt .
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu torch \
    && pip install -r requirements.txt

COPY main.py ./
COPY routes ./routes
COPY services ./services

RUN useradd --create-home app && mkdir -p /models && chown -R app /models /app
USER app
VOLUME ["/models"]
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status==200 else 1)"
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
