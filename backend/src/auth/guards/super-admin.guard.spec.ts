import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { SuperAdminGuard } from './super-admin.guard';

describe('SuperAdminGuard', () => {
  let guard: SuperAdminGuard;

  const createContext = (user?: {
    userId: string;
    platformRole: string;
  }): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as ExecutionContext;

  beforeEach(() => {
    guard = new SuperAdminGuard();
  });

  it('allows an authenticated SUPER_ADMIN', () => {
    const context = createContext({
      userId: 'admin-user-id',
      platformRole: 'SUPER_ADMIN',
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects a normal USER', () => {
    const context = createContext({
      userId: 'normal-user-id',
      platformRole: 'USER',
    });

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('rejects a request without an authenticated user', () => {
    const context = createContext();

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
