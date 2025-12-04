import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { UpdateProfileDto } from '../auth/dto/update-profile.dto';

const storage = diskStorage({
  destination: './uploads',
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `${file.fieldname}-${uniqueSuffix}${extname(file.originalname)}`);
  },
});

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('search')
  async searchUsers(
    @Query('q') query: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.usersService.searchUsers(
      query || '',
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Get('check-username/:username')
  @UseGuards(JwtAuthGuard)
  async checkUsername(
    @Param('username') username: string,
    @Request() req,
  ) {
    return this.usersService.checkUsernameAvailability(username, req.user.username);
  }

  @Get(':username')
  @UseGuards(OptionalJwtAuthGuard)
  async getProfile(
    @Param('username') username: string,
    @Request() req,
  ) {
    const currentUserId = req.user?.username;
    return this.usersService.getProfile(username, currentUserId);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'profilePicture', maxCount: 1 },
        { name: 'bannerPicture', maxCount: 1 },
      ],
      {
        storage,
        limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
        fileFilter: (req, file, cb) => {
          if (file.mimetype.startsWith('image/')) {
            cb(null, true);
          } else {
            cb(new Error('Only image files are allowed'), false);
          }
        },
      },
    ),
  )
  async updateProfile(
    @Request() req,
    @Body() updateProfileDto: UpdateProfileDto,
    @UploadedFiles() files: { profilePicture?: Express.Multer.File[]; bannerPicture?: Express.Multer.File[] },
  ) {
    const data: any = { ...updateProfileDto };
    
    if (files?.profilePicture?.[0]) {
      data.profilePicture = files.profilePicture[0].filename;
    }
    if (files?.bannerPicture?.[0]) {
      data.bannerPicture = files.bannerPicture[0].filename;
    }
    
    return this.usersService.updateProfile(req.user.username, data);
  }

  @Post(':username/follow')
  @UseGuards(JwtAuthGuard)
  async followUser(@Param('username') username: string, @Request() req) {
    return this.usersService.followUser(req.user.username, username);
  }

  @Delete(':username/follow')
  @UseGuards(JwtAuthGuard)
  async unfollowUser(@Param('username') username: string, @Request() req) {
    return this.usersService.unfollowUser(req.user.username, username);
  }

  @Get(':username/followers')
  async getFollowers(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.usersService.getFollowers(
      username,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }

  @Get(':username/following')
  async getFollowing(
    @Param('username') username: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    return this.usersService.getFollowing(
      username,
      parseInt(page, 10),
      parseInt(limit, 10),
    );
  }
}
