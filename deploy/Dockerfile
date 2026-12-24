FROM node:22-alpine
WORKDIR /app
COPY dist/波点货架.html dist/
COPY server/server.mjs server/
RUN mkdir -p /data && chown node:node /data
USER node
ENV PORT=3000 DB=/data/retrospot.db HTTPS=1 PROXY=1 NODE_NO_WARNINGS=1
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server/server.mjs"]
