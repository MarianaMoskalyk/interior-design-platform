import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import type { SessionUser } from './auth.service.js';

export const COOKIE = 'roomplan_session';

export function sessionToken(req: Request) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE) return value;
  }
  return undefined;
}

type AuthedRequest = Request & { user?: SessionUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.auth.userByToken(sessionToken(req));
    if (!user) throw new UnauthorizedException('Увійдіть в акаунт');
    req.user = user;
    return true;
  }
}

@Injectable()
export class AdminGuard extends AuthGuard {
  constructor(@Inject(AuthService) auth: AuthService) {
    super(auth);
  }

  override async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (req.user?.role !== 'admin')
      throw new ForbiddenException('Потрібні права адміністратора');
    return true;
  }
}

export const UserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().user!.id,
);
