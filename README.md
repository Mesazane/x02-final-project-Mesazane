[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/tOygT8H3)

# MessyX - Full Stack Twitter/X Clone

A full-stack social media web application inspired by Twitter/X, built with NestJS (backend) and Next.js (frontend). Features include user authentication, posts with media uploads, likes, reposts, quote reposts, comments, direct messaging, notifications, follow system, and user profiles.

## Demo Video

[Youtube Link](https://youtu.be/I-zsd4dyjA0)

### Backend
- **NestJS 11** - Progressive Node.js framework
- **Prisma 6** - Next-generation ORM with SQLite
- **JWT Authentication** - Secure token-based authentication with refresh tokens
- **Passport.js** - Authentication middleware
- **bcryptjs** - Password hashing
- **class-validator** - Request validation
- **Multer** - File upload handling
- **Nodemailer** - Email notifications (optional)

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
│   │   ├── posts/          # Posts module (CRUD, likes, reposts)
│   │   ├── users/          # Users module (profiles, follows)
│   │   ├── messages/       # Direct messaging module
│   │   ├── notifications/  # Notifications module
│   │   ├── email/          # Email service
│   │   ├── upload/         # File upload handling
│   │   ├── main.ts         # Application entry point
│   │   ├── app.module.ts   # Root module
│   │   └── prisma.service.ts
│   ├── prisma/
│   │   └── schema.prisma   # Database schema
│   ├── uploads/            # Uploaded media files
│   └── test/
│       └── app.e2e-spec.ts # E2E tests
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── index.tsx           # Home feed
│   │   │   ├── search.tsx          # User search
│   │   │   ├── notifications.tsx   # Notifications page
│   │   │   ├── auth/               # Login & Register
│   │   │   ├── posts/              # Post pages (view, edit, reply, new)
│   │   │   ├── profile/            # User profiles
│   │   │   └── messages/           # Direct messages
│   │   ├── components/     # Reusable components
│   │   └── contexts/       # React contexts (Auth)
│   └── public/
│
└── README.md
```

## Features

### Authentication
- User registration with username, email, and password
- User login with JWT tokens
- Token refresh mechanism
- Secure logout
- Protected routes
- Email verification (optional, requires SMTP config)

### User Profiles
- View user profiles
- Edit profile (display name, bio, location, website, birthday)
- Profile picture upload
- Banner image upload
- Follow/Unfollow users
- View followers and following lists
- Change username (with cooldown)

### Posts
- Create posts (authenticated users)
- Media uploads (images, videos, GIFs)
- View all posts with pagination
- View single post with replies
- Edit own posts (with media preview)
- Delete own posts
- Reply to posts (nested replies)
- Like/Unlike posts
- Repost posts
- Quote repost (repost with comment + optional media)
- View post likes and reposts

### Comments
- Add comments to posts
- Media attachments in comments
- View all comments on a post

### Direct Messages
- Start conversations with users
- Send and receive messages
- File attachments in messages
- Message reactions (emoji)
- Edit messages
- Delete messages (soft delete)
- Reply to specific messages
- Read receipts
- Unread message count

### Notifications
- Like notifications
- Repost notifications
- Comment notifications
- Follow notifications
- Reply notifications
- Mention notifications (@username)
- Message notifications
- Mark as read
- Mark all as read
- Email notifications (optional)

### Search
- Search users by username or display name

### API Endpoints

#### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login user |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Logout user |
| GET | `/auth/profile` | Get current user profile |

#### Users
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/users` | Get all users |
| GET | `/users/search?q=` | Search users |
| GET | `/users/:username` | Get user profile |
| PATCH | `/users/:username` | Update user profile |
| POST | `/users/:username/follow` | Follow user |
| DELETE | `/users/:username/follow` | Unfollow user |
| GET | `/users/:username/followers` | Get followers |
| GET | `/users/:username/following` | Get following |

#### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/posts` | Get all posts (paginated) |
| GET | `/posts/:id` | Get single post with replies |
| GET | `/posts/user/:username` | Get user's posts |
| POST | `/posts` | Create new post |
| PATCH | `/posts/:id` | Update post |
| DELETE | `/posts/:id` | Delete post |
| POST | `/posts/:id/like` | Like post |
| DELETE | `/posts/:id/like` | Unlike post |
| POST | `/posts/:id/repost` | Repost |
| DELETE | `/posts/:id/repost` | Undo repost |
| GET | `/posts/:id/comments` | Get comments |
| POST | `/posts/:id/comments` | Add comment |

#### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/messages/conversations` | Get all conversations |
| POST | `/messages/conversations` | Start conversation |
| GET | `/messages/conversations/:id` | Get conversation messages |
| POST | `/messages/conversations/:id` | Send message |
| PATCH | `/messages/:id` | Edit message |
| DELETE | `/messages/:id` | Delete message |
| POST | `/messages/:id/reactions` | Add reaction |
| DELETE | `/messages/:id/reactions/:emoji` | Remove reaction |

#### Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/notifications` | Get all notifications |
| GET | `/notifications/unread-count` | Get unread count |
| PATCH | `/notifications/:id/read` | Mark as read |
| PATCH | `/notifications/read-all` | Mark all as read |

#### Upload
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/upload` | Upload file |
| GET | `/uploads/:filename` | Get uploaded file |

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

4. Configure environment variables:
   ```env
   DATABASE_URL="file:./dev.db"
   JWT_SECRET="your-secret-key"
   JWT_REFRESH_SECRET="your-refresh-secret"
   
   # Optional: Email notifications
   SMTP_HOST="smtp.example.com"
   SMTP_PORT=587
   SMTP_USER="your-email"
   SMTP_PASS="your-password"
   ```

5. Generate Prisma client and run migrations:
   ```bash
   pnpm prisma generate
   pnpm prisma migrate dev
   ```

6. Start the development server:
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

4. Configure environment:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:4000
   ```

5. Start the development server:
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
  username            String    @id
  email               String    @unique
  password            String
  displayName         String?
  bio                 String?
  location            String?
  birthday            DateTime?
  website             String?
  profilePicture      String?
  bannerPicture       String?
  refreshToken        String?
  emailVerified       Boolean   @default(false)
  lastUsernameChange  DateTime?
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt
  
  posts          Post[]
  likes          Like[]
  reposts        Repost[]
  comments       Comment[]
  followers      Follow[]
  following      Follow[]
  notifications  Notification[]
  conversations  Conversation[]
  messages       Message[]
}

model Post {
  id            String    @id @default(uuid())
  content       String
  mediaPath     String?
  mediaType     String?   // "image", "video", "gif"
  authorId      String
  replyToId     String?
  quotedPostId  String?   // For quote reposts
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  
  likes         Like[]
  reposts       Repost[]
  comments      Comment[]
  replies       Post[]
  notifications Notification[]
}

model Like {
  id        String   @id @default(uuid())
  userId    String
  postId    String
  createdAt DateTime @default(now())
  @@unique([userId, postId])
}

model Repost {
  id        String   @id @default(uuid())
  userId    String
  postId    String
  createdAt DateTime @default(now())
  @@unique([userId, postId])
}

model Comment {
  id        String   @id @default(uuid())
  content   String
  mediaPath String?
  mediaType String?
  userId    String
  postId    String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Follow {
  id          String   @id @default(uuid())
  followerId  String
  followingId String
  createdAt   DateTime @default(now())
  @@unique([followerId, followingId])
}

model Notification {
  id          String   @id @default(uuid())
  type        String   // "like", "repost", "comment", "follow", "reply", "mention", "message"
  read        Boolean  @default(false)
  recipientId String
  senderId    String?
  postId      String?
  message     String?
  createdAt   DateTime @default(now())
}

model Conversation {
  id           String    @id @default(uuid())
  participant1 String
  participant2 String
  messages     Message[]
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  @@unique([participant1, participant2])
}

model Message {
  id             String   @id @default(uuid())
  content        String
  attachmentPath String?
  attachmentName String?
  attachmentType String?
  senderId       String
  conversationId String
  read           Boolean  @default(false)
  readAt         DateTime?
  isEdited       Boolean  @default(false)
  editedAt       DateTime?
  isDeleted      Boolean  @default(false)
  replyToId      String?
  createdAt      DateTime @default(now())
  
  reactions      MessageReaction[]
}

model MessageReaction {
  id        String   @id @default(uuid())
  emoji     String
  userId    String
  messageId String
  createdAt DateTime @default(now())
  @@unique([userId, messageId, emoji])
}
```

## Screenshots

The application features a Twitter/X-like interface with:
- Home feed with posts
  <img width="1633" height="1010" alt="image" src="https://github.com/user-attachments/assets/3dfa8f16-6338-4ef3-a445-f4ec43e8bd60" />

- User profiles with followers/following
  <img width="1633" height="1010" alt="image" src="https://github.com/user-attachments/assets/0c59d630-f351-4b6f-a1c3-bb63e11c3bd0" />

- Direct messaging with reactions
  <img width="1633" height="1010" alt="image" src="https://github.com/user-attachments/assets/b74de655-bdf4-4fb5-a71b-ebd523f77942" />

- Real-time notifications
  <img width="1633" height="1010" alt="image" src="https://github.com/user-attachments/assets/c2643b1e-56cb-4f47-95a7-1aa292e4ab80" />

- Media upload support
  <img width="1633" height="1010" alt="image" src="https://github.com/user-attachments/assets/aeefe953-fb7c-408d-878b-2ca1efd9d822" />
