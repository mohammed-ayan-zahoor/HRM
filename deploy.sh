#!/usr/bin/env bash
# ==============================================================
# 1-Command Production Deploy / Update Script for VPS
# Usage: ./deploy.sh
# ==============================================================

set -e

echo "🚀 Starting HRM Production Deployment..."

# 1. Pull latest code if using git
if [ -d .git ]; then
    echo "📥 Pulling latest git updates..."
    git pull origin main
fi

# 2. Install dependencies (skip redundant Chromium download if system Chrome is used)
echo "📦 Installing dependencies..."
PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true npm ci

# 3. Build optimized production Next.js bundle (memory-capped for shared VPS)
echo "🏗️ Building Next.js production bundle..."
mkdir -p public uploads backups
NODE_OPTIONS='--max-old-space-size=1536' npx next build

# 4. Restart server via PM2 or Docker
if command -v pm2 &> /dev/null; then
    if pm2 describe hrm-warehouse &> /dev/null; then
        echo "🔄 Restarting PM2 process hrm-warehouse..."
        pm2 restart hrm-warehouse --update-env
    else
        echo "🔄 Starting PM2 process hrm-warehouse on port ${PORT:-3010}..."
        NODE_ENV=production PORT="${PORT:-3010}" pm2 start node_modules/next/dist/bin/next --name hrm-warehouse --max-memory-restart 900M -- start -p "${PORT:-3010}"
    fi
    pm2 save
elif [ -f docker-compose.yml ] && command -v docker &> /dev/null; then
    echo "🐳 Restarting Docker containers..."
    docker compose down && docker compose up -d --build
else
    echo "⚠️ Neither PM2 nor Docker found. Run: npm run start"
fi

echo "✅ HRM Deployment completed successfully!"
