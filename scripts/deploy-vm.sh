#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  echo "docker is required on the VM" >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "docker compose plugin is required on the VM" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  echo "Missing .env in $ROOT_DIR. Deployment aborted." >&2
  exit 1
fi

: "${DOCKERHUB_USERNAME:?DOCKERHUB_USERNAME is required}"
: "${IMAGE_TAG:?IMAGE_TAG is required}"

BACKEND_IMAGE="${BACKEND_IMAGE:-${DOCKERHUB_USERNAME}/oa-hub-backend:${IMAGE_TAG}}"
JUDGE_CPP_IMAGE="${JUDGE_CPP_IMAGE:-${DOCKERHUB_USERNAME}/oa-hub-judge-cpp:${IMAGE_TAG}}"
JUDGE_PYTHON_IMAGE="${JUDGE_PYTHON_IMAGE:-${DOCKERHUB_USERNAME}/oa-hub-judge-python:${IMAGE_TAG}}"
JUDGE_JAVA_IMAGE="${JUDGE_JAVA_IMAGE:-${DOCKERHUB_USERNAME}/oa-hub-judge-java:${IMAGE_TAG}}"

JUDGE_IMAGE_CPP="${JUDGE_IMAGE_CPP:-$JUDGE_CPP_IMAGE}"
JUDGE_IMAGE_PYTHON="${JUDGE_IMAGE_PYTHON:-$JUDGE_PYTHON_IMAGE}"
JUDGE_IMAGE_JAVA="${JUDGE_IMAGE_JAVA:-$JUDGE_JAVA_IMAGE}"

export BACKEND_IMAGE JUDGE_CPP_IMAGE JUDGE_PYTHON_IMAGE JUDGE_JAVA_IMAGE
export JUDGE_IMAGE_CPP JUDGE_IMAGE_PYTHON JUDGE_IMAGE_JAVA

if [[ -n "${DOCKERHUB_TOKEN:-}" ]]; then
  echo "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USERNAME" --password-stdin
fi

mkdir -p .deploy
CURRENT_ENV_FILE=".deploy/current-images.env"
PREVIOUS_ENV_FILE=".deploy/previous-images.env"
PENDING_ENV_FILE=".deploy/pending-images.env"

if [[ -f "$CURRENT_ENV_FILE" ]]; then
  cp "$CURRENT_ENV_FILE" "$PREVIOUS_ENV_FILE"
fi

write_state_file() {
  local target="$1"
  cat > "$target" <<STATE
BACKEND_IMAGE=$BACKEND_IMAGE
JUDGE_CPP_IMAGE=$JUDGE_CPP_IMAGE
JUDGE_PYTHON_IMAGE=$JUDGE_PYTHON_IMAGE
JUDGE_JAVA_IMAGE=$JUDGE_JAVA_IMAGE
JUDGE_IMAGE_CPP=$JUDGE_IMAGE_CPP
JUDGE_IMAGE_PYTHON=$JUDGE_IMAGE_PYTHON
JUDGE_IMAGE_JAVA=$JUDGE_IMAGE_JAVA
STATE
}

rollback() {
  trap - ERR
  echo "Deployment failed. Attempting rollback..." >&2

  if [[ ! -f "$PREVIOUS_ENV_FILE" ]]; then
    echo "No previous deployment state found. Manual intervention required." >&2
    exit 1
  fi

  set -a
  source "$PREVIOUS_ENV_FILE"
  set +a

  export BACKEND_IMAGE JUDGE_CPP_IMAGE JUDGE_PYTHON_IMAGE JUDGE_JAVA_IMAGE
  export JUDGE_IMAGE_CPP JUDGE_IMAGE_PYTHON JUDGE_IMAGE_JAVA

  docker compose pull backend judge-cpp judge-python judge-java
  docker compose up -d --no-build mongo judge-cpp judge-python judge-java backend

  cp "$PREVIOUS_ENV_FILE" "$CURRENT_ENV_FILE"

  echo "Rollback finished." >&2
  exit 1
}

trap rollback ERR

write_state_file "$PENDING_ENV_FILE"

docker compose pull backend judge-cpp judge-python judge-java

docker compose up -d --no-build mongo judge-cpp judge-python judge-java backend

APP_PORT="${PORT:-}"
if [[ -z "$APP_PORT" && -f .env ]]; then
  APP_PORT="$(grep -E '^PORT=' .env | tail -n1 | cut -d '=' -f2- | tr -d '\"' || true)"
fi
HEALTH_URL="${HEALTHCHECK_URL:-http://127.0.0.1:${APP_PORT:-5000}/health}"
ATTEMPTS=20

for ((i=1; i<=ATTEMPTS; i++)); do
  if curl -fsS "$HEALTH_URL" >/dev/null; then
    trap - ERR
    mv "$PENDING_ENV_FILE" "$CURRENT_ENV_FILE"
    echo "Deployment successful: $IMAGE_TAG"
    exit 0
  fi
  sleep 3
done

echo "Health check failed at $HEALTH_URL" >&2
exit 1
