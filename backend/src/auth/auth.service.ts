import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtPayloadDto } from './dto/jwt-payload.dto';
import { EmailService } from '../email/email.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private emailService: EmailService,
  ) {}

  async register(registerDto: RegisterDto) {
    const { username, email, password, displayName } = registerDto;

    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { username },
    });

    if (existingUser) {
      throw new ConflictException('Username already exists');
    }

    // Check if email already exists
    const existingEmail = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await this.prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        displayName: displayName || username,
      },
    });

    // Send welcome email
    try {
      await this.emailService.sendWelcomeEmail(email, displayName || username);
    } catch (error) {
      console.error('Failed to send welcome email:', error);
    }

    // Generate tokens
    const tokens = await this.generateTokens({ username: user.username });

    // Save refresh token
    await this.prisma.user.update({
      where: { username },
      data: { refreshToken: tokens.refreshToken },
    });

    return {
      user: {
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        profilePicture: user.profilePicture,
      },
      ...tokens,
    };
  }

  async login(loginDto: LoginDto) {
    const { username, password } = loginDto;

    // Find user
    const user = await this.prisma.user.findUnique({
      where: { username },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Generate tokens
    const tokens = await this.generateTokens({ username: user.username });

    // Save refresh token
    await this.prisma.user.update({
      where: { username },
      data: { refreshToken: tokens.refreshToken },
    });

    return {
      user: {
        username: user.username,
        displayName: user.displayName,
        profilePicture: user.profilePicture,
      },
      ...tokens,
    };
  }

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    const { refreshToken } = refreshTokenDto;

    try {
      // Verify refresh token
      const payload = this.jwtService.verify<JwtPayloadDto>(refreshToken, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      // Find user with matching refresh token
      const user = await this.prisma.user.findUnique({
        where: { username: payload.username },
      });

      if (!user || user.refreshToken !== refreshToken) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Generate new tokens
      const tokens = await this.generateTokens({ username: user.username });

      // Update refresh token
      await this.prisma.user.update({
        where: { username: user.username },
        data: { refreshToken: tokens.refreshToken },
      });

      return {
        user: {
          username: user.username,
          displayName: user.displayName,
          profilePicture: user.profilePicture,
        },
        ...tokens,
      };
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async logout(username: string) {
    await this.prisma.user.update({
      where: { username },
      data: { refreshToken: null },
    });

    return { message: 'Logged out successfully' };
  }

  async getProfile(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        username: true,
        displayName: true,
        createdAt: true,
        _count: {
          select: { posts: true },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      username: user.username,
      displayName: user.displayName,
      createdAt: user.createdAt,
      postsCount: user._count.posts,
    };
  }

  private async generateTokens(payload: JwtPayloadDto) {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync({ ...payload }, {
        expiresIn: 900, // 15 minutes in seconds
      }),
      this.jwtService.signAsync({ ...payload }, {
        expiresIn: 604800, // 7 days in seconds
      }),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }
}
