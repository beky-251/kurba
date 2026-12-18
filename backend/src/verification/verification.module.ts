import { Module } from '@nestjs/common';
import { VerificationAuthorizationService } from './verification-authorization.service';
import { VerificationService } from './verification.service';

@Module({
  providers: [
    VerificationService,
    VerificationAuthorizationService,
  ],
  exports: [
    VerificationService,
    VerificationAuthorizationService,
  ],
})
export class VerificationModule {}