import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  parseCurrent,
  parseLogin,
  parseName,
  parsePasswordChange,
  parseRegister,
  parseRemember,
} from './auth-input.js';
import { AuthGuard, COOKIE, UserId, sessionToken } from './auth.guard.js';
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
    const user = await this.auth.login(parseLogin(body));
    return this.start(res, user, parseRemember(body));
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, cookieOptions());
  }

  @Patch('me')
  @UseGuards(AuthGuard)
  async rename(@UserId() id: string, @Body() body: unknown) {
    return { user: await this.auth.rename(id, parseName(body)) };
  }

  /** Інші пристрої вийдуть з акаунта, а цей отримує новий сеанс. */
  @Put('password')
  @UseGuards(AuthGuard)
  async changePassword(
    @UserId() id: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = parsePasswordChange(body);
    return this.start(res, await this.auth.changePassword(id, input));
  }

  @Delete('me')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async remove(
    @UserId() id: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.remove(id, parseCurrent(body));
    res.clearCookie(COOKIE, cookieOptions());
  }

  /** Без remember браузер забуде сеанс, коли його закриють. */
  private async start(res: Response, user: SessionUser, remember = true) {
    res.cookie(COOKIE, await this.auth.token(user), {
      ...cookieOptions(),
      ...(remember && { maxAge: SESSION_MS }),
    });
    return { user };
  }
}
