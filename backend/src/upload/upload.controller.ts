import {
  Controller,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('upload')
export class UploadController {
  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  uploadFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    // Determine media type
    let mediaType = 'image';
    if (file.mimetype.startsWith('video/')) {
      mediaType = 'video';
    } else if (file.mimetype === 'image/gif') {
      mediaType = 'gif';
    }

    return {
      mediaPath: file.filename,
      mediaType,
      originalName: file.originalname,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  @Post('media')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  uploadMedia(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    // Determine media type
    let mediaType = 'image';
    if (file.mimetype.startsWith('video/')) {
      mediaType = 'video';
    } else if (file.mimetype === 'image/gif') {
      mediaType = 'gif';
    }

    return {
      mediaPath: file.filename,
      mediaType,
      originalName: file.originalname,
      size: file.size,
      mimetype: file.mimetype,
    };
  }
}
