import { IsString, MinLength, IsOptional, IsIn } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  content: string;

  @IsString()
  @IsOptional()
  mediaPath?: string;

  @IsString()
  @IsOptional()
  @IsIn(['image', 'video', 'gif'])
  mediaType?: string;
}
