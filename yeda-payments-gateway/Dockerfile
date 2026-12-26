FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --system --uid 10001 --home /nonexistent --shell /usr/sbin/nologin gateway \
 && mkdir -p /var/lib/yeda-gateway && chown gateway:gateway /var/lib/yeda-gateway
WORKDIR /srv/gateway
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY fixtures ./fixtures
USER gateway
EXPOSE 8000
# One worker on purpose: the payout record and rate limits live in this one process.
CMD ["uvicorn", "app.main:app_from_env", "--factory", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--no-server-header", "--no-access-log"]
