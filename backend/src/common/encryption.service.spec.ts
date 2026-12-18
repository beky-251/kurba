import { EncryptionService } from './encryption.service';

describe('EncryptionService', () => {
  const originalKey = process.env.ENCRYPTION_KEY;
  const validKey = 'a'.repeat(64);

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.ENCRYPTION_KEY;
    } else {
      process.env.ENCRYPTION_KEY = originalKey;
    }
  });

  it('rejects a missing encryption key', () => {
    delete process.env.ENCRYPTION_KEY;

    expect(() => new EncryptionService()).toThrow(
      'ENCRYPTION_KEY must be configured',
    );
  });

  it('rejects an incorrectly sized encryption key', () => {
    process.env.ENCRYPTION_KEY = 'abcd';

    expect(() => new EncryptionService()).toThrow(
      'ENCRYPTION_KEY must be configured',
    );
  });

  it('encrypts and decrypts an account number', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();
    const accountNumber = '1000123456789';

    const encrypted = service.encrypt(accountNumber);

    expect(Buffer.isBuffer(encrypted)).toBe(true);
    expect(encrypted.toString('utf8')).not.toContain(accountNumber);
    expect(service.decrypt(encrypted)).toBe(accountNumber);
  });

  it('uses a different initialization vector for each encryption', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    const first = service.encrypt('1000123456789');
    const second = service.encrypt('1000123456789');

    expect(first.equals(second)).toBe(false);
    expect(first.subarray(1, 13).equals(second.subarray(1, 13))).toBe(false);
  });

  it('detects modified encrypted data', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    const encrypted = service.encrypt('1000123456789');
    encrypted[encrypted.length - 1] ^= 1;

    expect(() => service.decrypt(encrypted)).toThrow(
      'Encrypted data failed integrity verification.',
    );
  });

  it('rejects unsupported encrypted data versions', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    expect(() => service.decrypt(Buffer.from([2, 1, 2, 3]))).toThrow(
      'Encrypted data is invalid or unsupported.',
    );
  });

  it('rejects empty values', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    expect(() => service.encrypt('')).toThrow('Cannot encrypt an empty value.');
  });

  it('masks account numbers while preserving the final four characters', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    expect(service.mask('1000123456789')).toBe('********6789');
    expect(service.mask('1234')).toBe('****');
  });

  it('removes spaces before masking', () => {
    process.env.ENCRYPTION_KEY = validKey;
    const service = new EncryptionService();

    expect(service.mask('1000 1234 5678')).toBe('********5678');
  });
});
