FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

# Install dependencies from the lockfile so builds are fast and reproducible.
# (Installing the unpinned dependency list with pip makes the resolver backtrack
# for many minutes and can pull versions that conflict with pydantic-ai.)
RUN pip install --no-cache-dir uv==0.12.13
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv export --frozen --no-dev --no-emit-project --format requirements-txt > /tmp/requirements.txt \
    && uv pip install --system --no-cache -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt \
    && pip uninstall -y uv

COPY backend/src/ /app/src/
COPY scripts/ /app/scripts/
COPY data/ /app/data/
RUN chmod +x /app/scripts/init.sh

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
