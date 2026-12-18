import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { VerificationAuthorizationService } from './verification-authorization.service';
import { VerificationService } from './verification.service';

describe('VerificationService', () => {
  let service: VerificationService;

  const prisma = {};
  const authorization = {
    authorizeRequest: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: VerificationAuthorizationService,
          useValue: authorization,
        },
      ],
    }).compile();

    service = module.get<VerificationService>(VerificationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should fail safely when provider confirmation is unavailable', () => {
    expect(service.getProviderUnavailableResult()).toEqual({
      status: 'UNAVAILABLE',
      reasonCode: 'PROVIDER_INTEGRATION_UNAVAILABLE',
      message:
        'Payment could not be verified because trusted provider confirmation is unavailable.',
    });
  });
});
