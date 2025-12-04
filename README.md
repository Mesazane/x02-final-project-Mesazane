[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/tOygT8H3)

# Final Project - Full Stack Web Application

A full-stack web application built with NestJS (backend) and Next.js (frontend), featuring user authentication, posts management with replies, and comprehensive E2E testing.

## Technologies Used

This project combines technologies learned from exercises e02-e08:

### Backend
- **NestJS 11** - Progressive Node.js framework
- **Prisma 6** - Next-generation ORM with SQLite
- **JWT Authentication** - Secure token-based authentication
- **Passport.js** - Authentication middleware
- **bcryptjs** - Password hashing
- **class-validator** - Request validation

### Frontend
- **Next.js 15** - React framework with Pages Router
- **React 19** - UI library
- **Bootstrap 5.3** - CSS framework
- **TypeScript** - Type safety

### Testing
- **Jest** - Testing framework
- **Supertest** - HTTP assertions

## Project Structure

```
x02-final-project-Mesazane/
├── backend/
│   ├── src/
│   │   ├── auth/           # Authentication module
│   │   ├── posts/          # Posts module
│   │   ├── main.ts         # Application entry point
│   │   ├── app.module.ts   # Root module
│   │   └── prisma.service.ts
│   ├── prisma/
│   │   └── schema.prisma   # Database schema
│   └── test/
│       └── app.e2e-spec.ts # E2E tests
│
├── frontend/
│   ├── src/
│   │   ├── pages/          # Next.js pages
│   │   ├── components/     # Reusable components
│   │   └── contexts/       # React contexts
│   └── ...
│
└── README.md
```

## Features

### Authentication
- ✅ User registration with username and password
- ✅ User login with JWT tokens
- ✅ Token refresh mechanism
- ✅ Secure logout
- ✅ Protected routes

### Posts
- ✅ Create posts (authenticated users)
- ✅ View all posts with pagination
- ✅ View single post with replies
- ✅ Edit own posts
- ✅ Delete own posts
- ✅ Reply to posts (nested replies)

### API Endpoints

#### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login user |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Logout user |
| GET | `/auth/profile` | Get current user profile |

#### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/posts` | Get all posts (paginated) |
| GET | `/posts/:id` | Get single post with replies |
| POST | `/posts` | Create new post |
| PATCH | `/posts/:id` | Update post |
| DELETE | `/posts/:id` | Delete post |

## Setup Instructions

### Prerequisites
- Node.js 18+
- pnpm (recommended) or npm

### Backend Setup

1. Navigate to backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

3. Create environment file:
   ```bash
   cp .env.example .env
   ```

4. Generate Prisma client and run migrations:
   ```bash
   pnpm prisma generate
   pnpm prisma migrate dev
   ```

5. Start the development server:
   ```bash
   pnpm start:dev
   ```

The backend will run on `http://localhost:4000`

### Frontend Setup

1. Navigate to frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   pnpm install
   ```

3. Create environment file:
   ```bash
   cp .env.example .env.local
   ```

4. Start the development server:
   ```bash
   pnpm dev
   ```

The frontend will run on `http://localhost:3000`

### Running E2E Tests

```bash
cd backend
pnpm test:e2e
```

## Database Schema

```prisma
model User {
  username     String   @id
  password     String
  displayName  String?
  refreshToken String?
  posts        Post[]
}

model Post {
  id        String   @id @default(uuid())
  content   String
  authorId  String
  author    User     @relation(fields: [authorId], references: [username])
  replyToId String?
  replyTo   Post?    @relation("PostReplies", fields: [replyToId], references: [id])
  replies   Post[]   @relation("PostReplies")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```