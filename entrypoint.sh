#!/bin/sh
set -e

# Determina la directory persistente da DATABASE_URL (default: /app/data)
if [ -n "${DATABASE_URL:-}" ]; then
  DB_PATH="${DATABASE_URL#file:}"
  DATA_DIR="$(dirname "$DB_PATH")"
else
  DATA_DIR="/app/data"
fi

# Assicura che la directory dati e la sottocartella assets esistano
mkdir -p "$DATA_DIR" "$DATA_DIR/assets"

# Se avviato come root, ripara automaticamente i permessi per l'utente nextjs (1001:1001)
# e poi abbassa i privilegi prima di avviare node server.js
if [ "$(id -u)" = "0" ]; then
  TARGET_UID="${APP_UID:-1001}"
  TARGET_GID="${APP_GID:-1001}"

  if [ "$(stat -c '%u:%g' "$DATA_DIR" 2>/dev/null || echo '')" != "${TARGET_UID}:${TARGET_GID}" ] || \
     [ "$(stat -c '%u:%g' "$DATA_DIR/assets" 2>/dev/null || echo '')" != "${TARGET_UID}:${TARGET_GID}" ] || \
     ! gosu nextjs test -w "$DATA_DIR" 2>/dev/null; then
    echo "[entrypoint] Aggiornamento permessi $DATA_DIR -> ${TARGET_UID}:${TARGET_GID}..."
    chown -R "${TARGET_UID}:${TARGET_GID}" "$DATA_DIR"
  fi

  # Controlla anche eventuali file .db/.wal/.shm creati come root da backup o copie manuali
  if [ -n "${DB_PATH:-}" ]; then
    for f in "$DB_PATH" "${DB_PATH}-wal" "${DB_PATH}-shm"; do
      if [ -e "$f" ] && [ "$(stat -c '%u:%g' "$f" 2>/dev/null || echo '')" != "${TARGET_UID}:${TARGET_GID}" ]; then
        chown "${TARGET_UID}:${TARGET_GID}" "$f"
      fi
    done
  fi

  exec gosu nextjs "$@"
fi

exec "$@"
