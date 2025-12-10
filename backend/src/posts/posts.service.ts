import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PostsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  private readonly postInclude = {
    author: {
      select: {
        username: true,
        displayName: true,
        profilePicture: true,
      },
    },
    replyTo: {
      select: {
        id: true,
        content: true,
        author: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    },
    quotedPost: {
      select: {
        id: true,
        content: true,
        mediaPath: true,
        mediaType: true,
        createdAt: true,
        author: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    },
    _count: {
      select: {
        replies: true,
        likes: true,
        reposts: true,
        comments: true,
      },
    },
  };

  async create(createPostDto: CreatePostDto, authorId: string) {
    const { content, replyToId, quotedPostId, mediaPath, mediaType } = createPostDto;

    // If replying to a post, verify the parent post exists
    if (replyToId) {
      const parentPost = await this.prisma.post.findUnique({
        where: { id: replyToId },
      });

      if (!parentPost) {
        throw new NotFoundException('Parent post not found');
      }
    }

    // If quoting a post, verify it exists
    if (quotedPostId) {
      const quotedPost = await this.prisma.post.findUnique({
        where: { id: quotedPostId },
      });

      if (!quotedPost) {
        throw new NotFoundException('Quoted post not found');
      }
    }

    const post = await this.prisma.post.create({
      data: {
        content,
        authorId,
        replyToId,
        quotedPostId,
        mediaPath,
        mediaType,
      },
      include: this.postInclude,
    });

    // Notify parent post author about reply
    if (replyToId) {
      const parentPost = await this.prisma.post.findUnique({
        where: { id: replyToId },
      });
      if (parentPost && parentPost.authorId !== authorId) {
        await this.notificationsService.createNotification(
          'reply',
          parentPost.authorId,
          authorId,
          post.id,
          content,
        );
      }
    }

    // Notify quoted post author about quote
    if (quotedPostId) {
      const quotedPost = await this.prisma.post.findUnique({
        where: { id: quotedPostId },
      });
      if (quotedPost && quotedPost.authorId !== authorId) {
        await this.notificationsService.createNotification(
          'repost',
          quotedPost.authorId,
          authorId,
          post.id,
          `Quoted your post: "${content.substring(0, 50)}..."`,
        );
      }
    }

    // Notify users mentioned in the post content
    const mentions = content.match(/@(\w+)/g);
    if (mentions) {
      const mentionedUsernames = [...new Set(mentions.map(m => m.substring(1)))];
      for (const username of mentionedUsernames) {
        // Don't notify yourself
        if (username === authorId) continue;
        
        // Check if user exists
        const mentionedUser = await this.prisma.user.findUnique({
          where: { username },
        });
        
        if (mentionedUser) {
          await this.notificationsService.createNotification(
            'mention',
            username,
            authorId,
            post.id,
            content.substring(0, 100),
          );
        }
      }
    }

    return post;
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    currentUserId?: string,
    search?: string,
    authorFilter?: string,
    dateFrom?: string,
    dateTo?: string,
  ) {
    const skip = (page - 1) * limit;

    const where: any = {
      replyToId: null, // Only get top-level posts
    };

    // Search filter
    if (search) {
      where.content = { contains: search };
    }

    // Author filter
    if (authorFilter) {
      where.authorId = authorFilter;
    }

    // Date filters
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) {
        where.createdAt.gte = new Date(dateFrom);
      }
      if (dateTo) {
        where.createdAt.lte = new Date(dateTo);
      }
    }

    const [posts, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        include: this.postInclude,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.post.count({ where }),
    ]);

    // Add user-specific data (liked, reposted)
    const postsWithUserData = await Promise.all(
      posts.map(async (post) => {
        let liked = false;
        let reposted = false;

        if (currentUserId) {
          const [like, repost] = await Promise.all([
            this.prisma.like.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
            this.prisma.repost.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
          ]);
          liked = !!like;
          reposted = !!repost;
        }

        return { ...post, liked, reposted };
      }),
    );

    return {
      posts: postsWithUserData,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string, currentUserId?: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        ...this.postInclude,
        replies: {
          include: {
            author: {
              select: {
                username: true,
                displayName: true,
                profilePicture: true,
              },
            },
            _count: {
              select: {
                replies: true,
                likes: true,
                reposts: true,
                comments: true,
              },
            },
          },
          orderBy: {
            createdAt: 'asc',
          },
        },
        comments: {
          include: {
            user: {
              select: {
                username: true,
                displayName: true,
                profilePicture: true,
              },
            },
          },
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    // Add user-specific data
    let liked = false;
    let reposted = false;

    if (currentUserId) {
      const [like, repost] = await Promise.all([
        this.prisma.like.findUnique({
          where: {
            userId_postId: {
              userId: currentUserId,
              postId: post.id,
            },
          },
        }),
        this.prisma.repost.findUnique({
          where: {
            userId_postId: {
              userId: currentUserId,
              postId: post.id,
            },
          },
        }),
      ]);
      liked = !!like;
      reposted = !!repost;
    }

    return { ...post, liked, reposted };
  }

  async findByUser(
    username: string,
    page: number = 1,
    limit: number = 10,
    currentUserId?: string,
  ) {
    const skip = (page - 1) * limit;

    const [posts, total] = await Promise.all([
      this.prisma.post.findMany({
        where: { 
          authorId: username,
          replyToId: null, // Only top-level posts
        },
        include: this.postInclude,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.post.count({
        where: { 
          authorId: username,
          replyToId: null,
        },
      }),
    ]);

    // Add user-specific data
    const postsWithUserData = await Promise.all(
      posts.map(async (post) => {
        let liked = false;
        let reposted = false;

        if (currentUserId) {
          const [like, repost] = await Promise.all([
            this.prisma.like.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
            this.prisma.repost.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
          ]);
          liked = !!like;
          reposted = !!repost;
        }

        return { ...post, liked, reposted };
      }),
    );

    return {
      posts: postsWithUserData,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get user's replies (posts that are replies to other posts)
  async findUserReplies(
    username: string,
    page: number = 1,
    limit: number = 10,
    currentUserId?: string,
  ) {
    const skip = (page - 1) * limit;

    const [posts, total] = await Promise.all([
      this.prisma.post.findMany({
        where: { 
          authorId: username,
          replyToId: { not: null }, // Only replies
        },
        include: this.postInclude,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.post.count({
        where: { 
          authorId: username,
          replyToId: { not: null },
        },
      }),
    ]);

    const postsWithUserData = await this.addUserDataToPosts(posts, currentUserId);

    return {
      posts: postsWithUserData,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get user's posts with media
  async findUserMedia(
    username: string,
    page: number = 1,
    limit: number = 10,
    currentUserId?: string,
  ) {
    const skip = (page - 1) * limit;

    const [posts, total] = await Promise.all([
      this.prisma.post.findMany({
        where: { 
          authorId: username,
          mediaPath: { not: null },
        },
        include: this.postInclude,
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.post.count({
        where: { 
          authorId: username,
          mediaPath: { not: null },
        },
      }),
    ]);

    const postsWithUserData = await this.addUserDataToPosts(posts, currentUserId);

    return {
      posts: postsWithUserData,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get user's reposts
  async findUserReposts(
    username: string,
    page: number = 1,
    limit: number = 10,
    currentUserId?: string,
  ) {
    const skip = (page - 1) * limit;

    const [reposts, total] = await Promise.all([
      this.prisma.repost.findMany({
        where: { userId: username },
        include: {
          post: {
            include: this.postInclude,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.repost.count({
        where: { userId: username },
      }),
    ]);

    const posts = reposts.map(r => r.post);
    const postsWithUserData = await this.addUserDataToPosts(posts, currentUserId);

    return {
      posts: postsWithUserData,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Helper function to add liked/reposted status
  private async addUserDataToPosts(posts: any[], currentUserId?: string) {
    return Promise.all(
      posts.map(async (post) => {
        let liked = false;
        let reposted = false;

        if (currentUserId) {
          const [like, repost] = await Promise.all([
            this.prisma.like.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
            this.prisma.repost.findUnique({
              where: {
                userId_postId: {
                  userId: currentUserId,
                  postId: post.id,
                },
              },
            }),
          ]);
          liked = !!like;
          reposted = !!repost;
        }

        return { ...post, liked, reposted };
      }),
    );
  }

  async update(id: string, updatePostDto: UpdatePostDto, username: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (post.authorId !== username) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    return this.prisma.post.update({
      where: { id },
      data: {
        content: updatePostDto.content,
      },
      include: this.postInclude,
    });
  }

  async remove(id: string, username: string) {
    const post = await this.prisma.post.findUnique({
      where: { id },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (post.authorId !== username) {
      throw new ForbiddenException('You can only delete your own posts');
    }

    await this.prisma.post.delete({
      where: { id },
    });

    return { message: 'Post deleted successfully' };
  }

  // LIKES
  async likePost(postId: string, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    try {
      const like = await this.prisma.like.create({
        data: {
          userId,
          postId,
        },
      });

      // Notify post author
      if (post.authorId !== userId) {
        await this.notificationsService.createNotification(
          'like',
          post.authorId,
          userId,
          postId,
        );
      }

      return like;
    } catch (error) {
      throw new ConflictException('Already liked this post');
    }
  }

  async unlikePost(postId: string, userId: string) {
    try {
      await this.prisma.like.delete({
        where: {
          userId_postId: {
            userId,
            postId,
          },
        },
      });
      return { message: 'Post unliked' };
    } catch (error) {
      throw new NotFoundException('Like not found');
    }
  }

  // REPOSTS
  async repostPost(postId: string, userId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    try {
      const repost = await this.prisma.repost.create({
        data: {
          userId,
          postId,
        },
      });

      // Notify post author
      if (post.authorId !== userId) {
        await this.notificationsService.createNotification(
          'repost',
          post.authorId,
          userId,
          postId,
        );
      }

      return repost;
    } catch (error) {
      throw new ConflictException('Already reposted this post');
    }
  }

  async unrepostPost(postId: string, userId: string) {
    try {
      await this.prisma.repost.delete({
        where: {
          userId_postId: {
            userId,
            postId,
          },
        },
      });
      return { message: 'Repost removed' };
    } catch (error) {
      throw new NotFoundException('Repost not found');
    }
  }

  // COMMENTS
  async addComment(
    postId: string,
    userId: string,
    createCommentDto: CreateCommentDto,
  ) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: createCommentDto.content,
        mediaPath: createCommentDto.mediaPath,
        mediaType: createCommentDto.mediaType,
        userId,
        postId,
      },
      include: {
        user: {
          select: {
            username: true,
            displayName: true,
            profilePicture: true,
          },
        },
      },
    });

    // Notify post author
    if (post.authorId !== userId) {
      await this.notificationsService.createNotification(
        'comment',
        post.authorId,
        userId,
        postId,
        createCommentDto.content,
      );
    }

    return comment;
  }

  async getComments(postId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [comments, total] = await Promise.all([
      this.prisma.comment.findMany({
        where: { postId },
        include: {
          user: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.comment.count({ where: { postId } }),
    ]);

    return {
      comments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async deleteComment(commentId: string, userId: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
    });

    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.userId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.comment.delete({
      where: { id: commentId },
    });

    return { message: 'Comment deleted' };
  }

  // Get users who liked a post
  async getLikes(postId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [likes, total] = await Promise.all([
      this.prisma.like.findMany({
        where: { postId },
        include: {
          user: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.like.count({ where: { postId } }),
    ]);

    return {
      users: likes.map((l) => l.user),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get users who reposted
  async getReposts(postId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [reposts, total] = await Promise.all([
      this.prisma.repost.findMany({
        where: { postId },
        include: {
          user: {
            select: {
              username: true,
              displayName: true,
              profilePicture: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.repost.count({ where: { postId } }),
    ]);

    return {
      users: reposts.map((r) => r.user),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
