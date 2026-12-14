FROM node:22-bookworm-slim

# Chromium do sistema (via apt) traz consigo todas as shared libs que o Chrome
# headless precisa (libnss3, libatk, fontes, etc.) -- mais confiavel em produção
# do que depender do Chromium embutido que o Puppeteer baixaria sozinho.
RUN apt-get update && apt-get install -y --no-install-recommends \
      chromium \
      dumb-init \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
RUN npx prisma generate

EXPOSE 3000

ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "-c", "npx prisma migrate deploy && node app.js"]
