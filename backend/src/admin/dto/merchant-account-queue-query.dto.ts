import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class MerchantAccountQueueQueryDto {
  @IsOptional()
  @IsIn(['PENDING', 'ACTIVE', 'REJECTED'])
  status?: 'PENDING' | 'ACTIVE' | 'REJECTED' = 'PENDING';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
