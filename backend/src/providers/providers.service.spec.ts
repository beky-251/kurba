import { ProvidersService } from './providers.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ProvidersService', () => {
  let service: ProvidersService;

  const prisma = {
    provider: {
      findMany: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ProvidersService(prisma as unknown as PrismaService);

    prisma.provider.findMany.mockResolvedValue([
      {
        id: 'provider-1',
        code: 'CBE',
        name: 'Commercial Bank of Ethiopia',
        description: 'Catalog entry only.',
        countryCode: 'ET',
        isActive: true,
      },
      {
        id: 'provider-2',
        code: 'TELEBIRR',
        name: 'telebirr',
        description: 'Catalog entry only.',
        countryCode: 'ET',
        isActive: true,
      },
    ]);
  });

  it('returns active providers from the catalog', async () => {
    const result = await service.findAll();

    expect(prisma.provider.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        countryCode: true,
        isActive: true,
      },
    });

    expect(result).toHaveLength(2);
    expect(result.map((provider) => provider.code)).toEqual([
      'CBE',
      'TELEBIRR',
    ]);
  });

  it('marks every catalog provider as not configured', async () => {
    const result = await service.findAll();

    expect(
      result.every(
        (provider) =>
          provider.integrationStatus === 'NOT_CONFIGURED' &&
          provider.automatedVerificationAvailable === false,
      ),
    ).toBe(true);
  });

  it('does not select sensitive connection or credential fields', async () => {
    await service.findAll();

    const query = prisma.provider.findMany.mock.calls[0][0];

    expect(query.select).not.toHaveProperty('connections');
    expect(query.select).not.toHaveProperty('encryptedCredentials');
    expect(query.select).not.toHaveProperty('merchantAccounts');
  });

  it('returns an empty list when no active providers exist', async () => {
    prisma.provider.findMany.mockResolvedValue([]);

    await expect(service.findAll()).resolves.toEqual([]);
  });
});
