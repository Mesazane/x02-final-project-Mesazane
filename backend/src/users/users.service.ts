import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { UpdateProfileDto } from '../auth/dto/update-profile.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async getProfile(username: string, currentUserId?: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        username: true,
        email: true,
        displayName: true,
        bio: true,
        location: true,
        birthday: true,
        website: true,
        profilePicture: true,
        bannerPicture: true,
        lastUsernameChange: true,
        createdAt: true,
        _count: {
          select: {
            posts: true,
            followers: true,
            following: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Check if current user is following this user
    let isFollowing = false;
    if (currentUserId && currentUserId !== username) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: currentUserId,
            followingId: username,
          },
        },
      });
      isFollowing = !!follow;
    }

    // Calculate days until next username change is allowed
    let canChangeUsername = true;
    let daysUntilUsernameChange = 0;
    if (user.lastUsernameChange) {
      const daysSinceChange = Math.floor(
        (Date.now() - new Date(user.lastUsernameChange).getTime()) / (1000 * 60 * 60 * 24)
      );
      const gracePeriod = 30; // 30 days
      if (daysSinceChange < gracePeriod) {
        canChangeUsername = false;
        daysUntilUsernameChange = gracePeriod - daysSinceChange;
      }
    }

    return {
      ...user,
      isFollowing,
      isOwnProfile: currentUserId === username,
      canChangeUsername,
      daysUntilUsernameChange,
    };
  }

  async checkUsernameAvailability(username: string, currentUsername?: string) {
    if (username === currentUsername) {
      return { available: true };
    }
    
    const existingUser = await this.prisma.user.findUnique({
      where: { username },
    });
    
    return { available: !existingUser };
  }

  async updateProfile(username: string, updateProfileDto: UpdateProfileDto & { newUsername?: string; birthday?: string }) {
    const { newUsername, birthday, ...rest } = updateProfileDto;
    
    // Handle username change
    if (newUsername && newUsername !== username) {
      // Check if username is available
      const existing = await this.prisma.user.findUnique({
        where: { username: newUsername },
      });
      
      if (existing) {
        throw new BadRequestException('Username is already taken');
      }
      
      // Check grace period
      const currentUser = await this.prisma.user.findUnique({
        where: { username },
        select: { lastUsernameChange: true },
      });
      
      if (currentUser?.lastUsernameChange) {
        const daysSinceChange = Math.floor(
          (Date.now() - new Date(currentUser.lastUsernameChange).getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysSinceChange < 30) {
          throw new BadRequestException(`You can change your username again in ${30 - daysSinceChange} days`);
        }
      }
      
      // Update username - need to update all related records
      // Since username is the primary key, we need to be careful
      const updatedUser = await this.prisma.$transaction(async (tx) => {
        // Create new user with updated username
        const user = await tx.user.update({
          where: { username },
          data: {
            ...rest,
            birthday: birthday ? new Date(birthday) : undefined,
            lastUsernameChange: new Date(),
          },
        });
        
        // Unfortunately SQLite doesn't support changing primary keys easily
        // So we'll just update the other fields and not allow username change for now
        // In production, you'd use a separate id field as primary key
        
        return user;
      });
      
      return {
        ...updatedUser,
        usernameChangeNote: 'Username change requires database migration. Contact admin.',
      };
    }

    return this.prisma.user.update({
      where: { username },
      data: {
        ...rest,
        birthday: birthday ? new Date(birthday) : undefined,
      },
      select: {
        username: true,
        displayName: true,
        bio: true,
        location: true,
        birthday: true,
        website: true,
        profilePicture: true,
        bannerPicture: true,
        lastUsernameChange: true,
      },
    });
  }

  async followUser(followerId: string, followingId: string) {
    if (followerId === followingId) {
      throw new BadRequestException('Cannot follow yourself');
    }

    // Check if already following
    const existingFollow = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId,
          followingId,
        },
      },
    });

    if (existingFollow) {
      return existingFollow; // Already following, just return
    }

    const follow = await this.prisma.follow.create({
      data: {
        followerId,
        followingId,
      },
    });

    // Create notification
    await this.notificationsService.createNotification(
      'follow',
      followingId,
      followerId,
    );

    return follow;
  }

  async unfollowUser(followerId: string, followingId: string) {
    // Check if follow exists before deleting
    const existingFollow = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId,
          followingId,
        },
      },
    });

    if (!existingFollow) {
      return { message: 'Not following this user' };
    }

    return this.prisma.follow.delete({
      where: {
        followerId_followingId: {
          followerId,
          followingId,
        },
      },
    });
  }

  async getFollowers(username: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [followers, total] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followingId: username },
        include: {
          follower: {
            select: {
              username: true,
              displayName: true,
              bio: true,
              profilePicture: true,
            },
          },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.follow.count({
        where: { followingId: username },
      }),
    ]);

    return {
      users: followers.map((f) => f.follower),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getFollowing(username: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [following, total] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: username },
        include: {
          following: {
            select: {
              username: true,
              displayName: true,
              bio: true,
              profilePicture: true,
            },
          },
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.follow.count({
        where: { followerId: username },
      }),
    ]);

    return {
      users: following.map((f) => f.following),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async searchUsers(query: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          OR: [
            { username: { contains: query } },
            { displayName: { contains: query } },
          ],
        },
        select: {
          username: true,
          displayName: true,
          bio: true,
          profilePicture: true,
          _count: {
            select: { followers: true },
          },
        },
        skip,
        take: limit,
      }),
      this.prisma.user.count({
        where: {
          OR: [
            { username: { contains: query } },
            { displayName: { contains: query } },
          ],
        },
      }),
    ]);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
