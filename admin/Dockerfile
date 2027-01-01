FROM node:22-alpine AS builder
WORKDIR /app

COPY admin/package*.json ./
RUN npm ci

COPY admin/ .
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_CLIENT_URL=http://localhost:5174
ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_CLIENT_URL=$VITE_CLIENT_URL
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY

RUN npm run build

FROM nginx:1.27-alpine
COPY admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
