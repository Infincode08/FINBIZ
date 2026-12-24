FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
# tsx is a runtime dependency here, so install everything.
RUN npm ci --include=dev
COPY . .
RUN mkdir -p storage-data && chown -R node:node storage-data
USER node
EXPOSE 4000
HEALTHCHECK CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migrates, creates the restricted database role, then starts the API as that role.
CMD ["npm","run","start:cloud"]
