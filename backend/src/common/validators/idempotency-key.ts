import { BadRequestException } from '@nestjs/common';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{16,255}$/;

export function validateIdempotencyKey(
  value: string | undefined,
): string {
  if (
    typeof value !== 'string' ||
    !IDEMPOTENCY_KEY_PATTERN.test(value)
  ) {
    throw new BadRequestException(
      'A valid Idempotency-Key header is required. Use 16 to 255 letters, numbers, dots, underscores, colons or hyphens.',
    );
  }

  return value;
}