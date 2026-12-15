# LUCIFERUS X

A modular AI creative platform starter. The repository contains a Cloudflare Worker/web interface and a separate FastAPI generation orchestrator for a ComfyUI host.

## Current capabilities

- Cloudflare Worker API for chat and image requests.
- Static web studio served through the Worker assets binding.
- Browser-local command memory, chat history, and saved upgrade plans.
- Optional FastAPI job API that submits workflows to ComfyUI and records job state in PostgreSQL.

## Important status

This repository is a starter implementation, not a fully provisioned AI service. Video generation workflows, GPU hosting, model training/fine-tuning, persistent user accounts, and production monitoring are not configured by this repository alone. The upgrade planner creates proposals; it does not train models or modify its own code.

## Web deployment

The GitHub Actions workflow in `.github/workflows/deploy.yml` deploys the Worker when these repository secrets are configured:

- `CLOUDFLARE_API_TOKEN`: Cloudflare API token with permission to deploy Workers and manage the relevant account.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.

The Worker also requires the Cloudflare Workers AI binding configured in `wrangler.jsonc`. If these GitHub secrets are missing, the deployment workflow will fail; no deployment is implied by a successful Git commit.

## GPU engine deployment

The GPU engine requires a separately provisioned server with Docker, PostgreSQL (provided by Compose), and ComfyUI running with the required models and workflows installed.

1. Copy `.env.example` to `.env` on the GPU host.
2. Replace every placeholder with real values. Use long random secrets; do not commit `.env`.
3. Set `COMFYUI_URL` to the ComfyUI address reachable from the GPU host.
4. Start the stack with `docker compose up -d --build`.
5. Put the FastAPI service behind a trusted HTTPS reverse proxy or secure tunnel. Compose binds port 8000 to localhost only; do not expose the unauthenticated network path directly.
6. Set the Cloudflare Worker variable `GPU_ENGINE_URL` to that HTTPS endpoint and add the Worker secret `LUCIFERUS_API_KEY` with the same value used by the GPU engine.

The FastAPI service expects Bearer authentication. The Worker forwards the configured API key using the Bearer scheme.

## Security notes

- Never put API keys in frontend JavaScript, Git history, or public configuration.
- Rotate any secret that has ever been committed.
- Restrict the GPU API to HTTPS and trusted network paths.
- Browser-local memory and history are stored on the current device only; they are not account-synced or encrypted application storage.

## Repository layout

```text
.
├── .github/workflows/deploy.yml
├── docker-compose.yml
├── workers.js
├── wrangler.jsonc
├── index.html
├── luciferus.js
└── gpu-engine/
    ├── main.py
    ├── requirements.txt
    ├── Dockerfile
    └── .dockerignore
```
