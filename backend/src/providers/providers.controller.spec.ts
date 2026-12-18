import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';

describe('ProvidersController', () => {
  let controller: ProvidersController;

  const providersService = {
    findAll: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    controller = new ProvidersController(
      providersService as unknown as ProvidersService,
    );

    providersService.findAll.mockResolvedValue([
      {
        id: 'provider-1',
        code: 'CBE',
        name: 'Commercial Bank of Ethiopia',
        integrationStatus: 'NOT_CONFIGURED',
        automatedVerificationAvailable: false,
      },
    ]);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('returns providers from the provider service', async () => {
    const result = await controller.findAll();

    expect(providersService.findAll).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(1);
    expect(result[0].code).toBe('CBE');
  });
});
