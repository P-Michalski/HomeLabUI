# syntax=docker/dockerfile:1.7
# HomeLabUI frontend (Angular) served by nginx, which also forwards /api to the backend.
# Build from the frontend/ directory:
#   docker build -t homelabui-frontend frontend

# ---- Build: the production bundle ----
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npx ng build --configuration production

# ---- Run: unprivileged nginx with the static files ----
FROM nginxinc/nginx-unprivileged:1.28-alpine
LABEL org.opencontainers.image.title="HomeLabUI frontend" \
      org.opencontainers.image.description="Web app of HomeLabUI, a dashboard for home labs" \
      org.opencontainers.image.source="https://github.com/P-Michalski/HomeLabUI" \
      org.opencontainers.image.licenses="AGPL-3.0"

# Where nginx forwards /api; the compose file runs the backend under this name.
ENV BACKEND_URL=http://backend:8080 \
    NGINX_ENVSUBST_FILTER=^BACKEND_URL$

COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist/frontend/browser /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
