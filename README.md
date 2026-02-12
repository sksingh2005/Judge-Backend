# OA Hub Backend

Production-oriented Node/Express backend for question management, AI extraction, and sandboxed code execution.

## Structure

```
oa_hub_backend/
├── app.js                      # Express app factory (middleware + route wiring)
├── server.js                   # Process bootstrap (env -> DB -> listen)
├── config/
│   ├── env.js                  # Environment loading/normalized config
│   ├── db.js                   # Mongo connection
│   ├── rateLimit.js            # Global/admin limiter factories
│   └── services.js             # External clients (Groq, Cloudinary)
├── middleware/
│   ├── adminAuth.js            # Admin auth + device verification route
│   ├── errorHandler.js         # Global error handler
│   └── requestLogger.js        # Access log middleware
├── routes/
│   ├── index.js                # Top-level route registration
│   ├── core.js                 # Health, feedback, upload, AI extraction
│   ├── execute.js              # /api/execute judge endpoint
│   ├── questions.js            # Aggregates question modules
│   ├── questions-public.js     # Public question browse/read APIs
│   ├── questions-submission.js # Question creation pipeline
│   ├── questions-admin.js      # Admin moderation/edit routes
│   └── companies.js            # Company and search routes
├── judge/                      # Sandbox runner + language driver builders
├── models/                     # Mongoose models
└── utils/                      # Shared sanitizers/helpers
```

## Startup Flow

1. `server.js` loads env via `config/env.js`
2. DB connection is established (`await connectDB()`)
3. `createApp()` wires middleware/services/routes
4. Server starts listening only after DB is ready

## Route Flow

- `app.js` initializes shared dependencies once (Groq, Cloudinary, validators, admin middleware)
- Dependencies are injected into route modules through `registerRoutes(app, deps)`
- Route files stay focused by domain; business logic should remain in corresponding domain module

## Conventions

- Keep route handlers small and domain-scoped
- Move reusable transformations/validation to `utils/`
- Keep startup and process concerns in `server.js`
- Keep app wiring in `app.js`
- Prefer config/service factories over inline initialization

## Judge Security Notes

Current hardening in this repository includes:
- Per-container resource limits (`memory`, `memory-swap`, `cpus`, `pids-limit`)
- Network isolation (`--network none`)
- Linux privilege hardening (`--cap-drop=ALL`, `no-new-privileges`)
- Read-only root filesystem with writable `tmpfs` execution area
- Non-root execution user inside judge containers
- Queue and concurrency controls in runner (`JUDGE_MAX_CONCURRENCY`, `JUDGE_MAX_QUEUE`)
- Endpoint-specific rate limit on `/api/execute`

Important residual risk:
- The backend mounts `/var/run/docker.sock` to spawn judge containers. This is a high-privilege interface.
- For stronger isolation, move execution to a dedicated judge service/VM (or separate node pool) and keep the API service away from the Docker socket.

## CI/CD (Docker Hub -> OCI VM)

This repository includes `/.github/workflows/ci-cd-oci.yml` with the following flow:

1. Validate code and compose config
2. Build and push these images to Docker Hub:
   - `oa-hub-backend`
   - `oa-hub-judge-cpp`
   - `oa-hub-judge-python`
   - `oa-hub-judge-java`
3. Deploy to Oracle OCI VM over SSH using `scripts/deploy-vm.sh`

Safety behavior:
- If build/push fails, deploy job does not run.
- If deploy health check fails, rollback is triggered to previously deployed images.

Required GitHub Secrets:
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`
- `OCI_VM_HOST`
- `OCI_VM_USER`
- `OCI_VM_SSH_KEY`
- `OCI_VM_PORT`
- `OCI_APP_DIR` (absolute path on VM where this repo is cloned)

VM requirements:
- Docker + Docker Compose plugin installed
- Repo cloned at `OCI_APP_DIR`
- Production `.env` present in that directory

One-time OCI VM setup:

```bash
cd /path/to/your/repo
chmod +x scripts/deploy-vm.sh
docker login -u <dockerhub-user>
docker compose pull
docker compose up -d --no-build
```

## Adding a New Endpoint

1. Choose/create the right domain route file in `routes/`
2. Use existing injected deps from `app.js` (or add minimal new deps)
3. Add shared helper logic to `utils/` if reused
4. Run syntax checks:

```bash
node --check server.js
node --check app.js
node --check routes/<file>.js
```
