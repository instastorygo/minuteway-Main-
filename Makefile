.PHONY: help backend-install backend-migrate backend-seed backend-run backend-test frontend-install frontend-run frontend-build frontend-test test

help:
	@echo "MinuteWay commands:"
	@echo "  make backend-install   Create venv and install backend dependencies"
	@echo "  make backend-migrate   Apply Alembic migrations"
	@echo "  make backend-seed      Load idempotent demo data"
	@echo "  make backend-run       Run FastAPI on :8000"
	@echo "  make frontend-install  Install frontend dependencies"
	@echo "  make frontend-run      Run Vite on :5173"
	@echo "  make test              Run backend and frontend tests"

backend-install:
	cd backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt

backend-migrate:
	cd backend && .venv/bin/alembic upgrade head

backend-seed:
	cd backend && .venv/bin/python -m scripts.seed_demo

backend-run:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

backend-test:
	cd backend && .venv/bin/pytest

frontend-install:
	cd frontend && npm install

frontend-run:
	cd frontend && npm run dev

frontend-build:
	cd frontend && npm run build

frontend-test:
	cd frontend && npm test

test: backend-test frontend-test
