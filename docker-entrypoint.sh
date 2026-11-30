#!/bin/sh
set -e

echo "==> Waiting for database to be ready..."
echo "==> Running Prisma schema synchronization..."
npx prisma db push --skip-generate

echo "==> Seeding database..."
npx tsx prisma/seed.ts || true

echo "==> Starting Next.js Production Server..."
exec "$@"

