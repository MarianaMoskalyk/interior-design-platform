import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { parseLogin, parseRegister } from './auth-input.js';
import { COOKIE, sessionToken } from './auth.guard.js';
import { AuthService, SESSION_MS } from './auth.service.js';
import type { SessionUser } from './auth.service.js';

// HttpOnly: скрипти сторінки не бачать сеанс.
// SameSite: інші сайти не надсилають запити від імені користувача.
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
});

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('me')
  async me(@Req() req: Request) {
    return { user: await this.auth.userByToken(sessionToken(req)) };
  }

  @Post('register')
  async register(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.start(res, await this.auth.register(parseRegister(body)));
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.start(res, await this.auth.login(parseLogin(body)));
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, cookieOptions());
  }

  private async start(res: Response, user: SessionUser) {
    res.cookie(COOKIE, await this.auth.token(user), {
      ...cookieOptions(),
      maxAge: SESSION_MS,
    });
    return { user };
  }
}
