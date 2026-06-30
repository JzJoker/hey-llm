# hey-llm — zero-dependency Node server. No build step, no npm install.
FROM node:24-alpine
WORKDIR /app
COPY package.json server.js ./
ENV PORT=8787
EXPOSE 8787
USER node
CMD ["node", "server.js"]
