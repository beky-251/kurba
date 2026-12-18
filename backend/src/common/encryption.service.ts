import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 1;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const HEADER_LENGTH = 1 + IV_LENGTH + AUTH_TAG_LENGTH;

@Injectable()
export class EncryptionService {
  private readonly key: Buffer;

  constructor() {
    const configuredKey = process.env.ENCRYPTION_KEY;

    if (!configuredKey || !/^[a-fA-F0-9]{64}$/.test(configuredKey)) {
      throw new Error(
        'ENCRYPTION_KEY must be configured as a 32-byte hexadecimal key.',
      );
    }

    this.key = Buffer.from(configuredKey, 'hex');
  }

  encrypt(plaintext: string): Buffer {
    if (typeof plaintext !== 'string' || plaintext.length === 0) {
      throw new Error('Cannot encrypt an empty value.');
    }

    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);

    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return Buffer.concat([Buffer.from([VERSION]), iv, authTag, ciphertext]);
  }

  decrypt(encrypted: Buffer): string {
    if (
      !Buffer.isBuffer(encrypted) ||
      encrypted.length < HEADER_LENGTH ||
      encrypted[0] !== VERSION
    ) {
      throw new Error('Encrypted data is invalid or unsupported.');
    }

    const iv = encrypted.subarray(1, 1 + IV_LENGTH);
    const authTag = encrypted.subarray(1 + IV_LENGTH, HEADER_LENGTH);
    const ciphertext = encrypted.subarray(HEADER_LENGTH);

    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, iv);
      decipher.setAuthTag(authTag);

      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new Error('Encrypted data failed integrity verification.');
    }
  }

  mask(accountNumber: string): string {
    const normalized = accountNumber.replace(/\s+/g, '');

    if (!normalized) {
      throw new Error('Cannot mask an empty account number.');
    }

    if (normalized.length <= 4) {
      return '****';
    }

    return `${'*'.repeat(Math.min(8, normalized.length - 4))}${normalized.slice(-4)}`;
  }
}
