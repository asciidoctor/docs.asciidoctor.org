#!/usr/bin/env bash
#
# Tests the DocSearch scraper with a test Algolia application.
# See README.adoc in this directory.

set -euo pipefail

readonly PRODUCTION_APPLICATION_ID=V1SEVEBOXX
readonly CONFIG_URL=https://docs.asciidoctor.org/docsearch-config.json
readonly IMAGE=docsearch-scraper
readonly CONTAINER=docsearch-scraper-test
readonly SEARCH_TERM=admonition
readonly WAIT_SECONDS=180
readonly WORK_DIR=${TMPDIR:-/tmp}/docsearch-scraper-test

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
readonly SCRIPT_DIR

print_usage() {
  cat <<USAGE
Usage: $(basename "$0") [--delete | --help]

Deletes the indexes of a test Algolia application and the local scraper images.
Then builds the image, runs the scraper and checks the new index.

  --delete  Only delete the indexes and the local images.
  --help    Show this message.

The script asks for the credentials if APPLICATION_ID and API_KEY are not set.
USAGE
}

# --- Preparation ---

check_required_commands() {
  local name
  for name in curl docker jq; do
    if ! command -v "$name" >/dev/null; then
      fail "$name is not installed"
    fi
  done
}

read_credentials() {
  if [ -z "${APPLICATION_ID:-}" ]; then
    read -rp 'Algolia Application ID: ' APPLICATION_ID
  fi
  if [ -z "${API_KEY:-}" ]; then
    read -rsp 'Algolia Admin API key: ' API_KEY
    echo
  fi

  if [[ ! $APPLICATION_ID =~ ^[A-Za-z0-9]+$ || ! $API_KEY =~ ^[A-Za-z0-9]+$ ]]; then
    fail 'The credentials are empty or not valid'
  fi
  if [ "${APPLICATION_ID^^}" = "$PRODUCTION_APPLICATION_ID" ]; then
    fail 'This is the production application. Use a test application'
  fi
  export APPLICATION_ID API_KEY
}

# The directory is also a lock. Two tests at the same time would delete the index of each other.
create_work_dir() {
  if ! mkdir -m 700 "$WORK_DIR" 2>/dev/null; then
    fail "Another test is running. If this is not correct, delete the directory $WORK_DIR"
  fi
  trap clean_up EXIT
}

# Removes the container also, because it continues to run if something stops the script.
clean_up() {
  docker rm --force "$CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}

download_config() {
  CONFIG_FILE=$WORK_DIR/config.json
  curl -fsSL -o "$CONFIG_FILE" "$CONFIG_URL"
  INDEX_NAME=$(jq -er .index_name "$CONFIG_FILE")
  export INDEX_NAME_TMP=${INDEX_NAME}_tmp
}

check_connection() {
  if ! call_algolia indexes >/dev/null; then
    fail 'Cannot connect to Algolia. Check the credentials'
  fi
}

# --- Clean up of the previous test ---

delete_indexes() {
  local index
  for index in "$INDEX_NAME" "$INDEX_NAME_TMP"; do
    log "Deleting index $index"
    call_algolia "indexes/$index" -X DELETE >/dev/null
    wait_for_records "$index" ''
  done
}

delete_images() {
  local image
  docker image ls --filter "reference=$IMAGE" --format '{{.Repository}}:{{.Tag}}' |
    while read -r image; do
      log "Deleting local image $image"
      docker image rm --force "$image" >/dev/null
    done
}

# --- Test ---

build_image() {
  log 'Building the image'
  docker build -t "$IMAGE" "$SCRIPT_DIR"
}

run_scraper() {
  local output=$WORK_DIR/output.log

  log 'Running the scraper. This takes some minutes'
  if ! docker run --rm --name "$CONTAINER" \
    -e APPLICATION_ID \
    -e API_KEY \
    -e INDEX_NAME_TMP \
    -e UPDATE_NB_HITS=false \
    -e CONFIG=/config.json \
    -v "$CONFIG_FILE:/config.json:ro" \
    "$IMAGE" 2>&1 | tee "$output"; then
    fail 'The scraper stopped before the end'
  fi

  if grep -qE 'Traceback|Error:' "$output"; then
    fail 'The output of the scraper contains errors'
  fi
  RECORDS=$(sed -n 's/^Nb hits: //p' "$output")
  if [ -z "$RECORDS" ]; then
    fail 'The scraper did not show the number of records'
  fi
}

check_index() {
  local results

  log 'Checking the index'
  wait_for_records "$INDEX_NAME" "$RECORDS"
  results=$(call_algolia "indexes/$INDEX_NAME/query" -d "{\"query\":\"$SEARCH_TERM\"}" | jq .nbHits)
  if [ "$results" -eq 0 ]; then
    fail "The search for '$SEARCH_TERM' found no results"
  fi
  echo "OK: index $INDEX_NAME has $RECORDS records, and the search for '$SEARCH_TERM' found $results results"
}

# --- Algolia API ---

# Usage: call_algolia <path> [curl options]
# Sends the credentials through stdin, so that they do not show in the list of processes.
call_algolia() {
  local path=$1
  shift
  curl -fsS -m 30 --config - "$@" "https://$APPLICATION_ID.algolia.net/1/$path" <<HEADERS
header = "X-Algolia-Application-Id: $APPLICATION_ID"
header = "X-Algolia-API-Key: $API_KEY"
HEADERS
}

# Prints the number of records of an index, or nothing if the index does not exist.
count_records() {
  local index=$1
  call_algolia indexes | jq -r --arg index "$index" '.items[] | select(.name == $index) | .entries'
}

# Algolia applies changes asynchronously, so this waits until the index has the expected number of records.
wait_for_records() {
  local index=$1 expected=$2 actual='' attempt
  for ((attempt = 0; attempt < WAIT_SECONDS; attempt++)); do
    actual=$(count_records "$index")
    if [ "$actual" = "$expected" ]; then
      return
    fi
    sleep 1
  done
  fail "Index $index has ${actual:-no} records, but the script expected ${expected:-no} records"
}

# --- Messages ---

log() {
  echo "==> $*"
}

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

main() {
  local delete_only=false
  case "${1:-}" in
    '') ;;
    --delete) delete_only=true ;;
    --help) print_usage; exit 0 ;;
    *) print_usage >&2; exit 2 ;;
  esac

  check_required_commands
  read_credentials
  create_work_dir
  download_config
  check_connection

  delete_indexes
  delete_images
  if [ "$delete_only" = true ]; then
    exit 0
  fi

  echo ""

  build_image
  run_scraper
  check_index
}

main "$@"
