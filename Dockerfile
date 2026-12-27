# Demo, API-key, and manual-relay modes can be hosted anywhere Node runs.
# Browser-login mode needs a real desktop browser and your logins,
# so run that mode on your own computer, not on a public host.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY public ./public
COPY src ./src
COPY skills ./skills
ENV PORT=4173 HOST=0.0.0.0 AGENT_MODE=mock
EXPOSE 4173
CMD ["node", "src/server.js"]
