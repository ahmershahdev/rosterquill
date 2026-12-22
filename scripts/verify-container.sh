#!/usr/bin/env bash
set -euo pipefail

image=${1:?Supply the image tag to build and verify}
version=${2:?Supply the application version}
revision=$(git rev-parse HEAD)
source_url="https://github.com/${GITHUB_REPOSITORY:-ahmershahdev/rosterquill}"

docker build --pull --tag "$image" \
  --label "org.opencontainers.image.source=$source_url" \
  --label "org.opencontainers.image.revision=$revision" \
  --label "org.opencontainers.image.version=$version" \
  --label 'org.opencontainers.image.title=Rosterquill' \
  --label 'org.opencontainers.image.description=Local-first educational institute management' \
  --label 'org.opencontainers.image.licenses=Apache-2.0' .

container="rq-package-$(openssl rand -hex 8)"
demo_credential="Rq!$(openssl rand -hex 24)"
if [[ ${GITHUB_ACTIONS:-} == true ]]; then
  echo "::add-mask::$demo_credential"
fi
docker run --detach --name "$container" --publish 127.0.0.1::8080 \
  --env ASPNETCORE_ENVIRONMENT=Development \
  --env Database__Provider=Sqlite \
  --env 'ConnectionStrings__Rosterquill=Data Source=/data/rosterquill.db;Default Timeout=15' \
  --env Database__Migrate=true --env Demo__Enabled=true \
  --env "Demo__Password=$demo_credential" \
  --env Email__Transport=Pickup --env Email__PickupDirectory=/data/mailbox \
  "$image" >/dev/null
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

address=$(docker port "$container" 8080/tcp)
[[ $address =~ ^127\.0\.0\.1:([0-9]+)$ ]]
base="http://127.0.0.1:${BASH_REMATCH[1]}"
ready=false
for attempt in $(seq 1 60); do
  if curl --fail --silent --max-time 2 "$base/" >/dev/null; then
    ready=true
    break
  fi
  sleep 2
done
if [[ $ready != true ]]; then
  docker logs --tail 50 "$container"
  exit 1
fi

home=$(curl --fail --silent --show-error "$base/")
[[ $home == *Rosterquill* ]]
workspace=$(curl --fail --silent --show-error "$base/workspace/sign-in")
bundle=$(printf '%s\n' "$workspace" | grep -oE 'src="[^"[:space:]]*main-[A-Za-z0-9]+\.js"' | head -n 1)
bundle=${bundle#src=\"}
bundle=${bundle%\"}
curl --fail --silent --show-error "$base/workspace/${bundle##*/}" >/dev/null
curl --fail --silent --show-error "$base/api/auth/csrf" >/dev/null
[[ $(curl --silent --output /dev/null --write-out '%{http_code}' "$base/api/auth/me") == 401 ]]
[[ $(docker inspect --format '{{.Config.User}}' "$image") == app ]]
echo "Verified $image on an isolated SQLite container."
