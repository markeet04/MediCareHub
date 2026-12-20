import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { MessageStatus, MessageTemplateKey, type MessageQuery } from '@hp/shared';
import { IsPhone, PageQueryDto } from '../common/validation';

export class MessageQueryDto extends PageQueryDto implements MessageQuery {
  @IsOptional()
  @IsPhone()
  phone?: string;

  @IsOptional()
  @IsEnum(MessageStatus)
  status?: MessageStatus;

  @IsOptional()
  @IsIn(Object.values(MessageTemplateKey))
  template?: MessageTemplateKey;
}
