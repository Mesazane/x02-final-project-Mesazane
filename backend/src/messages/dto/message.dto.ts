import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CreateMessageDto {
  @IsString()
  @IsNotEmpty()
  recipientUsername: string;

  @IsString()
  @IsOptional()
  content?: string;
}

export class SendMessageDto {
  @IsString()
  @IsOptional()
  content?: string;
}
