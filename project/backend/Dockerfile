FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini .
RUN useradd --system --no-create-home app && mkdir /data && chown app /data
USER app
ENV DATABASE_URL=sqlite:////data/optelos.db
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
