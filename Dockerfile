# Container for the Cloud Build trigger that deploys main to Cloud Run.
# The runtime stage matches the image scripts/publish104.mjs builds, so both
# release paths serve the same server. The build fails unless the container
# answers /healthz and reports the release it was built from.

FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node --from=build /src/dist ./dist
COPY --chown=node:node scripts/container-start.mjs ./
ENV NODE_ENV=production
USER node
RUN node container-start.mjs
CMD ["node","dist/server.cjs"]
