FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node backend ./backend
COPY --chown=node:node src/data/listings-snapshot.json ./src/data/listings-snapshot.json
RUN mkdir -p /data && chown node:node /data
ENV HOST=0.0.0.0 PORT=8787 NESTQ_DB_PATH=/data/nestq.sqlite
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "backend/server.mjs"]
