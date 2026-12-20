import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Rate limiting keyed by client IP — except sign-in, which is keyed by IP *and*
 * username. A whole hospital often shares one public IP (reception PCs, wards),
 * so an IP-only login limit would lock everyone out at shift change, while a
 * per-account key still stops password guessing against any single account.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const ip: string = req.ips?.length ? req.ips[0] : req.ip;
    const path: string = req.originalUrl ?? req.url ?? '';
    if (path.startsWith('/api/auth/login') && typeof req.body?.username === 'string') {
      return `${ip}:login:${req.body.username.trim().toLowerCase()}`;
    }
    return ip;
  }
}
