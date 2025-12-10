import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma.service';

describe('App E2E Tests', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  // Test user credentials
  const testUser = {
    username: 'testuser',
    email: 'testuser@example.com',
    password: 'testpassword123',
    displayName: 'Test User',
  };

  const testUser2 = {
    username: 'testuser2',
    email: 'testuser2@example.com',
    password: 'testpassword456',
    displayName: 'Test User 2',
  };

  let accessToken: string;
  let refreshToken: string;
  let accessToken2: string;
  let postId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    prisma = app.get(PrismaService);

    await app.init();

    // Clean up test data
    await prisma.post.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.post.deleteMany();
    await prisma.user.deleteMany();
    await app.close();
  });

  // ==================== Health Check ====================
  describe('Health Check', () => {
    it('GET / - should return welcome message', () => {
      return request(app.getHttpServer())
        .get('/')
        .expect(200)
        .expect('Final Project API - Welcome!');
    });

    it('GET /health - should return health status', () => {
      return request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .expect((res) => {
          expect(res.body.status).toBe('ok');
          expect(res.body.timestamp).toBeDefined();
        });
    });
  });

  // ==================== Auth Tests ====================
  describe('Auth', () => {
    describe('POST /auth/register', () => {
      it('should register a new user', () => {
        return request(app.getHttpServer())
          .post('/auth/register')
          .send(testUser)
          .expect(201)
          .expect((res) => {
            expect(res.body.user.username).toBe(testUser.username);
            expect(res.body.user.displayName).toBe(testUser.displayName);
            expect(res.body.accessToken).toBeDefined();
            expect(res.body.refreshToken).toBeDefined();
            accessToken = res.body.accessToken;
            refreshToken = res.body.refreshToken;
          });
      });

      it('should register second test user', () => {
        return request(app.getHttpServer())
          .post('/auth/register')
          .send(testUser2)
          .expect(201)
          .expect((res) => {
            accessToken2 = res.body.accessToken;
          });
      });

      it('should fail to register with existing username', () => {
        return request(app.getHttpServer())
          .post('/auth/register')
          .send(testUser)
          .expect(409);
      });

      it('should fail to register with short username', () => {
        return request(app.getHttpServer())
          .post('/auth/register')
          .send({
            username: 'ab',
            password: 'password123',
          })
          .expect(400);
      });

      it('should fail to register with short password', () => {
        return request(app.getHttpServer())
          .post('/auth/register')
          .send({
            username: 'newuser',
            password: '12345',
          })
          .expect(400);
      });
    });

    describe('POST /auth/login', () => {
      it('should login with valid credentials', () => {
        return request(app.getHttpServer())
          .post('/auth/login')
          .send({
            username: testUser.username,
            password: testUser.password,
          })
          .expect(200)
          .expect((res) => {
            expect(res.body.user.username).toBe(testUser.username);
            expect(res.body.accessToken).toBeDefined();
            expect(res.body.refreshToken).toBeDefined();
            accessToken = res.body.accessToken;
            refreshToken = res.body.refreshToken;
          });
      });

      it('should fail to login with invalid password', () => {
        return request(app.getHttpServer())
          .post('/auth/login')
          .send({
            username: testUser.username,
            password: 'wrongpassword',
          })
          .expect(401);
      });

      it('should fail to login with non-existent user', () => {
        return request(app.getHttpServer())
          .post('/auth/login')
          .send({
            username: 'nonexistent',
            password: 'password123',
          })
          .expect(401);
      });
    });

    describe('POST /auth/refresh', () => {
      it('should refresh tokens with valid refresh token', () => {
        return request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refreshToken })
          .expect(200)
          .expect((res) => {
            expect(res.body.accessToken).toBeDefined();
            expect(res.body.refreshToken).toBeDefined();
            accessToken = res.body.accessToken;
            refreshToken = res.body.refreshToken;
          });
      });

      it('should fail to refresh with invalid token', () => {
        return request(app.getHttpServer())
          .post('/auth/refresh')
          .send({ refreshToken: 'invalid-token' })
          .expect(401);
      });
    });

    describe('GET /auth/profile', () => {
      it('should get user profile with valid token', () => {
        return request(app.getHttpServer())
          .get('/auth/profile')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200)
          .expect((res) => {
            expect(res.body.username).toBe(testUser.username);
            expect(res.body.displayName).toBe(testUser.displayName);
          });
      });

      it('should fail to get profile without token', () => {
        return request(app.getHttpServer()).get('/auth/profile').expect(401);
      });

      it('should fail to get profile with invalid token', () => {
        return request(app.getHttpServer())
          .get('/auth/profile')
          .set('Authorization', 'Bearer invalid-token')
          .expect(401);
      });
    });
  });

  // ==================== Posts Tests ====================
  describe('Posts', () => {
    describe('POST /posts', () => {
      it('should create a new post', () => {
        return request(app.getHttpServer())
          .post('/posts')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ content: 'This is my first post!' })
          .expect(201)
          .expect((res) => {
            expect(res.body.content).toBe('This is my first post!');
            expect(res.body.author.username).toBe(testUser.username);
            expect(res.body.id).toBeDefined();
            postId = res.body.id;
          });
      });

      it('should create a reply to a post', () => {
        return request(app.getHttpServer())
          .post('/posts')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            content: 'This is a reply!',
            replyToId: postId,
          })
          .expect(201)
          .expect((res) => {
            expect(res.body.content).toBe('This is a reply!');
            expect(res.body.replyTo.id).toBe(postId);
          });
      });

      it('should fail to create post without authentication', () => {
        return request(app.getHttpServer())
          .post('/posts')
          .send({ content: 'This should fail' })
          .expect(401);
      });

      it('should fail to create post with empty content', () => {
        return request(app.getHttpServer())
          .post('/posts')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ content: '' })
          .expect(400);
      });

      it('should fail to reply to non-existent post', () => {
        return request(app.getHttpServer())
          .post('/posts')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            content: 'Reply to nothing',
            replyToId: 'non-existent-id',
          })
          .expect(404);
      });
    });

    describe('GET /posts', () => {
      it('should get all posts', () => {
        return request(app.getHttpServer())
          .get('/posts')
          .expect(200)
          .expect((res) => {
            expect(res.body.posts).toBeDefined();
            expect(Array.isArray(res.body.posts)).toBe(true);
            expect(res.body.pagination).toBeDefined();
          });
      });

      it('should get posts with pagination', () => {
        return request(app.getHttpServer())
          .get('/posts?page=1&limit=5')
          .expect(200)
          .expect((res) => {
            expect(res.body.pagination.page).toBe(1);
            expect(res.body.pagination.limit).toBe(5);
          });
      });
    });

    describe('GET /posts/:id', () => {
      it('should get a single post', () => {
        return request(app.getHttpServer())
          .get(`/posts/${postId}`)
          .expect(200)
          .expect((res) => {
            expect(res.body.id).toBe(postId);
            expect(res.body.content).toBe('This is my first post!');
            expect(res.body.replies).toBeDefined();
          });
      });

      it('should fail to get non-existent post', () => {
        return request(app.getHttpServer())
          .get('/posts/non-existent-id')
          .expect(404);
      });
    });

    describe('GET /posts/user/:username', () => {
      it('should get posts by user', () => {
        return request(app.getHttpServer())
          .get(`/posts/user/${testUser.username}`)
          .expect(200)
          .expect((res) => {
            expect(res.body.posts).toBeDefined();
            expect(Array.isArray(res.body.posts)).toBe(true);
          });
      });
    });

    describe('PATCH /posts/:id', () => {
      it('should update own post', () => {
        return request(app.getHttpServer())
          .patch(`/posts/${postId}`)
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ content: 'Updated post content' })
          .expect(200)
          .expect((res) => {
            expect(res.body.content).toBe('Updated post content');
          });
      });

      it('should fail to update post without authentication', () => {
        return request(app.getHttpServer())
          .patch(`/posts/${postId}`)
          .send({ content: 'This should fail' })
          .expect(401);
      });

      it("should fail to update another user's post", () => {
        return request(app.getHttpServer())
          .patch(`/posts/${postId}`)
          .set('Authorization', `Bearer ${accessToken2}`)
          .send({ content: 'Trying to update' })
          .expect(403);
      });

      it('should fail to update non-existent post', () => {
        return request(app.getHttpServer())
          .patch('/posts/non-existent-id')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ content: 'This should fail' })
          .expect(404);
      });
    });

    describe('DELETE /posts/:id', () => {
      let deletePostId: string;

      beforeAll(async () => {
        // Create a post to delete
        const res = await request(app.getHttpServer())
          .post('/posts')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ content: 'Post to delete' });
        deletePostId = res.body.id;
      });

      it("should fail to delete another user's post", () => {
        return request(app.getHttpServer())
          .delete(`/posts/${deletePostId}`)
          .set('Authorization', `Bearer ${accessToken2}`)
          .expect(403);
      });

      it('should delete own post', () => {
        return request(app.getHttpServer())
          .delete(`/posts/${deletePostId}`)
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(200)
          .expect((res) => {
            expect(res.body.message).toBe('Post deleted successfully');
          });
      });

      it('should fail to delete post without authentication', () => {
        return request(app.getHttpServer())
          .delete(`/posts/${postId}`)
          .expect(401);
      });

      it('should fail to delete non-existent post', () => {
        return request(app.getHttpServer())
          .delete('/posts/non-existent-id')
          .set('Authorization', `Bearer ${accessToken}`)
          .expect(404);
      });
    });
  });

  // ==================== Logout Test ====================
  describe('POST /auth/logout', () => {
    it('should logout user', () => {
      return request(app.getHttpServer())
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
        .expect((res) => {
          expect(res.body.message).toBe('Logged out successfully');
        });
    });

    it('should fail to logout without token', () => {
      return request(app.getHttpServer()).post('/auth/logout').expect(401);
    });
  });
});
