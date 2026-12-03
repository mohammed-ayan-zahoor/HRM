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
    git pull origin main || true
fi

# 2. Install dependencies (devDependencies needed for Tailwind/Next.js build)
echo "📦 Installing dependencies..."
npm ci

# 3. Build optimized production Next.js bundle
echo "🏗️ Building Next.js production bundle..."
npm run build

# 4. Restart server via PM2 or Docker
if command -v pm2 &> /dev/null; then
    echo "🔄 Reloading PM2 process..."
    pm2 reload ecosystem.config.cjs --env production || pm2 start ecosystem.config.cjs --env production
    pm2 save
elif [ -f docker-compose.yml ] && command -v docker &> /dev/null; then
    echo "🐳 Restarting Docker containers..."
    docker compose down && docker compose up -d --build
else
    echo "⚠️ Neither PM2 nor Docker found. Run: npm run start -p 3000"
fi

echo "✅ HRM Deployment completed successfully!"
