# Image for the Cloud Build trigger that deploys main to Cloud Run.
# The runtime stage matches the image scripts/publish104.mjs generates, so both
# release paths serve the same server. The build fails unless the server starts,
# answers /healthz and reports the release it was built from.

FROM node:24-bookworm-slim AS build
WORKDIR /src
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node --from=build /src/dist ./dist
COPY --chown=node:node scripts/container-start.mjs ./
ENV NODE_ENV=production
# Magazine saving is on by the owner's decision. Set it to false on the service to close it.
ENV LIFESTYLE_CMS_ENABLED=true
USER node
RUN node container-start.mjs
CMD ["node","dist/server.cjs"]
