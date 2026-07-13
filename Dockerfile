FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3100 \
    DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.js ./
COPY public ./public
# Pre-create /data owned by the runtime user so a named volume inherits
# this ownership on first use (a root-owned volume breaks uploads).
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 3100
USER node
CMD ["node", "server.js"]
