import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class VerificationActivityQueryDto {
  @IsOptional()
  @IsIn([
    'SUCCESS',
    'PENDING',
    'MISMATCH',
    'DUPLICATE',
    'NOT_FOUND',
    'UNAVAILABLE',
    'FAILED',
  ])
  status?:
    | 'SUCCESS'
    | 'PENDING'
    | 'MISMATCH'
    | 'DUPLICATE'
    | 'NOT_FOUND'
    | 'UNAVAILABLE'
    | 'FAILED';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}
