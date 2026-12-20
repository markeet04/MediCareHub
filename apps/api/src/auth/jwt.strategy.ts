import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { toRequestUser, type JwtPayload, type RequestUser } from '../common/auth/request-user';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: AppConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET'),
      issuer: 'hospital-platform',
    });
  }

  validate(payload: JwtPayload): RequestUser {
    return toRequestUser(payload);
  }
}
