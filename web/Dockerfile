FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Next.js saves the /api rewrite target at build time, so API_URL is a build argument, not a runtime variable.
ARG API_URL=http://api:3000
RUN API_URL=$API_URL npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY next.config.ts ./
COPY --from=build --chown=node /app/.next ./.next
USER node
EXPOSE 3001
CMD ["npm", "start"]
