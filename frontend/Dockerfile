
# =========================
# BUILD
# =========================

FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

# Backend URL for Vite production build
ARG VITE_API_BASE_URL
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build


# =========================
# SERVE
# =========================

FROM nginx:alpine

# nginx config for the target: nginx.conf (Compose, proxies to http://backend:8080) or
# nginx.cloudrun.conf (Cloud Run, proxies to the backend's Cloud Run URL)
ARG NGINX_CONF=nginx.conf
COPY ${NGINX_CONF} /etc/nginx/conf.d/default.conf

COPY --from=builder /app/dist /usr/share/nginx/html

# Cloud Run listens on 8080
EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
