import { IsString, IsOptional, IsUrl, IsDateString, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
  @IsString()
  @IsOptional()
  displayName?: string;

  @IsString()
  @IsOptional()
  bio?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsDateString()
  @IsOptional()
  @ValidateIf((o) => o.birthday !== '' && o.birthday !== null)
  birthday?: string;

  @IsOptional()
  @ValidateIf((o) => o.website !== '' && o.website !== null)
  @IsUrl()
  website?: string;

  @IsString()
  @IsOptional()
  profilePicture?: string;

  @IsString()
  @IsOptional()
  bannerPicture?: string;

  @IsString()
  @IsOptional()
  newUsername?: string;
}
