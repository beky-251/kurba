import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  async sendVerificationEmail(
    email: string,
    firstName: string,
    token: string,
  ): Promise<void> {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const from = process.env.SMTP_FROM;
    const appUrl = process.env.APP_PUBLIC_URL;

    if (
      !host ||
      !from ||
      !appUrl ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      throw new ServiceUnavailableException(
        'Email delivery is not configured.',
      );
    }

    let verificationUrl: URL;

    try {
      const baseUrl = new URL(appUrl);

      if (baseUrl.protocol !== 'https:' && baseUrl.hostname !== 'localhost') {
        throw new Error('HTTPS is required.');
      }

      verificationUrl = new URL('/verify-email', baseUrl);
      verificationUrl.searchParams.set('token', token);
    } catch {
      throw new ServiceUnavailableException(
        'Email verification URL is not configured correctly.',
      );
    }

    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (Boolean(user) !== Boolean(pass)) {
      throw new ServiceUnavailableException(
        'SMTP authentication is not configured correctly.',
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: process.env.SMTP_SECURE === 'true',
      ...(user && pass ? { auth: { user, pass } } : {}),
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const safeName = firstName.replace(/[&<>"']/g, '');

    try {
      await transporter.sendMail({
        from,
        to: email,
        subject: 'Verify your KURBA email address',
        text: [
          `Hello ${safeName},`,
          '',
          'Please verify your email address using this link:',
          verificationUrl.toString(),
          '',
          'This verification link expires in 30 minutes.',
          'If you did not create a KURBA account, you can ignore this email.',
        ].join('\n'),
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
            <h2>Welcome to KURBA</h2>
            <p>Hello ${safeName},</p>
            <p>Please verify your email address to activate your KURBA account.</p>
            <p>
              <a href="${verificationUrl.toString()}"
                 style="display:inline-block;padding:12px 22px;background:#172033;color:#ffffff;text-decoration:none;border-radius:8px">
                Verify email address
              </a>
            </p>
            <p>This link expires in 30 minutes.</p>
            <p>If you did not create a KURBA account, you can ignore this email.</p>
          </div>
        `,
      });
    } catch {
      throw new ServiceUnavailableException(
        'The verification email could not be sent. Please try again later.',
      );
    } finally {
      transporter.close();
    }
  }
}
