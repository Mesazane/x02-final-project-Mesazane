# Backend - NestJS API

REST API backend for the Final Project.

## Features

- JWT Authentication with refresh tokens
- User registration and login
- Posts CRUD with replies
- Prisma ORM with SQLite

## Quick Start

```bash
# Install dependencies
pnpm install

# Setup database
pnpm prisma generate
pnpm prisma migrate dev

# Run in development
pnpm start:dev

# Run tests
pnpm test:e2e
```

## Environment Variables

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-secret-key"
JWT_EXPIRATION="15m"
JWT_REFRESH_SECRET="your-refresh-secret"
JWT_REFRESH_EXPIRATION="7d"
PORT=4000
```
