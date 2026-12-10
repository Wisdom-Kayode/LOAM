FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG LOAM_CONTACT_EMAIL
ARG LOAM_TURNSTILE_SITE_KEY
COPY . .
RUN npm run build && node scripts/render-nginx.mjs

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080
USER nginx
CMD ["nginx", "-g", "daemon off;"]
