# Frontend - Next.js

Frontend application for the Final Project.

## Features

- Next.js 15 with Pages Router
- Bootstrap 5 for styling
- JWT authentication with context
- Protected routes

## Quick Start

```bash
# Install dependencies
pnpm install

# Run in development
pnpm dev
```

## Environment Variables

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Pages

- `/` - Home page with posts list
- `/auth/login` - Login page
- `/auth/register` - Registration page
- `/posts/new` - Create new post
- `/posts/[id]` - View post details
- `/posts/[id]/edit` - Edit post
- `/posts/[id]/reply` - Reply to post
