# One image runs the API and both workers; the command selects the process:
#   node server.js | npm run worker | npm run escalation-worker
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json server.js ./
COPY src ./src
# The OpenAPI files are read at runtime by /api/docs.
COPY openapi ./openapi
COPY scripts ./scripts
USER node
EXPOSE 5000
# Healthy only while MongoDB is connected (readiness), so compose waits for a usable API.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
