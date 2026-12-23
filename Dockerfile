# File Nanban by CodeQor — Node app + Python PyMuPDF for proper PDF text
# removal (redaction). Everything else runs in the browser.
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Python venv with PyMuPDF (server resolves .venv/bin/python first).
RUN python3 -m venv /app/.venv \
  && /app/.venv/bin/pip install --no-cache-dir "pymupdf>=1.24"

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY lib ./lib
COPY public ./public

ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
