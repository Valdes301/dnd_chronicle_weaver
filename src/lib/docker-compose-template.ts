export const DOCKER_COMPOSE_IMAGE = 'homenas301/dnd-chronicle-weaver:latest';
export const DOCKER_COMPOSE_UPDATE_CMD = 'docker compose pull && docker compose up -d';

export const DOCKER_COMPOSE_YAML = `version: '3.8'

services:
  tessitore-di-cronache:
    image: homenas301/dnd-chronicle-weaver:latest
    container_name: tessitore-di-cronache
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOSTNAME=0.0.0.0
      - DATABASE_URL=file:/app/data/dev.db
      # Chiave globale di base (usata da tutte le sezioni senza chiave dedicata)
      - GEMINI_API_KEY_MASTER=INSERISCI_LA_TUA_CHIAVE_GEMINI
      # Chiavi dedicate opzionali per singola sezione (lascia vuote o rimuovi se usi solo MASTER)
      - GEMINI_API_KEY_STORY=
      - GEMINI_API_KEY_SUMMARY=
      - GEMINI_API_KEY_WORLD=
      - GEMINI_API_KEY_SHOPS=
      - GEMINI_API_KEY_EXTRACTION=
      - GEMINI_API_KEY_IMPORT=
      # Opzionali: sovrascrivono il rilevamento automatico (utile dietro reverse proxy o bridge Docker)
      # - LAN_URL=http://192.168.1.120:3000
      # - PUBLIC_URL=https://cronache.tuodominio.it
    volumes:
      # Persistenza del database SQLite e degli asset/upload
      - ./data:/app/data
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://127.0.0.1:\${PORT:-3000}/ > /dev/null && curl -fsS http://127.0.0.1:\${PORT:-3000}/api/bootstrap > /dev/null || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
`;
