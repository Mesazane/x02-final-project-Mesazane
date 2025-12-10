import { IsString, MinLength, IsOptional, IsIn } from 'class-validator';

export class CreatePostDto {
  @IsString()
  @MinLength(1)
  content: string;

  @IsString()
  @IsOptional()
  replyToId?: string;

  @IsString()
  @IsOptional()
  quotedPostId?: string;

  @IsString()
  @IsOptional()
  mediaPath?: string;

  @IsString()
  @IsOptional()
  @IsIn(['image', 'video', 'gif'])
  mediaType?: string;
}
