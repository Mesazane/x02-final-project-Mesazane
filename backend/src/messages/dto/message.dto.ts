import { IsString, IsNotEmpty } from 'class-validator';

export class CreateMessageDto {
  @IsString()
  @IsNotEmpty()
  recipientUsername: string;

  @IsString()
  @IsNotEmpty()
  content: string;
}

export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  content: string;
}
