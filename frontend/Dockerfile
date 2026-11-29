# The web server: the built Angular app served by Caddy, which also terminates HTTPS and forwards the API
# to the backend container.
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build --configuration production

FROM caddy:2-alpine
COPY --from=build /src/dist/frontend/browser /srv
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 80 443
