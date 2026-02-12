FROM node:20-alpine

WORKDIR /app

# Required for judge/runner.js to invoke Docker from inside this container.
RUN apk add --no-cache docker-cli tini

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .
RUN mkdir -p /app/judge/temp

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
