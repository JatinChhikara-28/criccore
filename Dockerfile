FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund && rm -rf .next-postgres/cache

FROM base AS runtime
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/generated ./generated
COPY --from=build /app/.next-postgres ./.next-postgres
COPY --from=build /app/public ./public
COPY --from=build /app/lib/criccore-mail.jpg ./lib/criccore-mail.jpg
COPY --from=build /app/prisma/supabase-ca.crt ./prisma/supabase-ca.crt
COPY --from=build /app/package.json /app/next.config.mjs /app/deploy/validate.mjs ./
RUN mkdir -p .next-postgres/cache && chown node:node .next-postgres/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=8s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/library').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh","-c","node validate.mjs && exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p \"$PORT\""]
