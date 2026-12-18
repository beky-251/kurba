import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

interface AuthenticatedRequest {
  user?: {
    userId: string;
    platformRole: string;
  };
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (request.user?.platformRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Super administrator access is required.');
    }

    return true;
  }
}
