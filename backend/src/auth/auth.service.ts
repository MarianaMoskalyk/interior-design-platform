import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import type { parseLogin, parseRegister } from './auth-input.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const WRONG = 'Неправильна пошта або пароль';

const select = { id: true, name: true, email: true, role: true } as const;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

@Injectable()
export class AuthService {
  private readonly fails = new Map<string, number[]>();
  // Для невідомої пошти теж рахуємо хеш, щоб час відповіді її не видавав.
  private readonly dummyHash = hashPassword('unknown user');

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async register(
    input: ReturnType<typeof parseRegister>,
  ): Promise<SessionUser> {
    const { name, email, password } = input;
    try {
      // Роль із запиту не береться: нові користувачі завжди звичайні.
      return await this.prisma.user.create({
        data: { name, email, password_hash: await hashPassword(password) },
        select,
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException('Ця пошта вже зареєстрована');
      throw e;
    }
  }

  async login({
    email,
    password,
  }: ReturnType<typeof parseLogin>): Promise<SessionUser> {
    this.checkLimit(email);
    // Спробу записуємо до перевірки, щоб паралельні запити не обійшли межу.
    this.fails.set(email, [...(this.fails.get(email) ?? []), Date.now()]);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = await verifyPassword(
      password,
      user?.password_hash ?? (await this.dummyHash),
    );
    if (!user || !ok) throw new UnauthorizedException(WRONG);
    this.fails.delete(email);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  token(user: SessionUser) {
    return this.jwt.signAsync({ sub: user.id });
  }

  /** null — сеансу немає, він минув або користувача видалено. */
  async userByToken(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;
    let sub: unknown;
    try {
      ({ sub } = await this.jwt.verifyAsync<{ sub: unknown }>(token));
    } catch {
      return null;
    }
    if (typeof sub !== 'string') return null;
    return this.prisma.user.findUnique({ where: { id: sub }, select });
  }

  private checkLimit(email: string) {
    const now = Date.now();
    for (const [key, times] of this.fails) {
      const fresh = times.filter((t) => now - t < FAIL_WINDOW_MS);
      if (fresh.length) this.fails.set(key, fresh);
      else this.fails.delete(key);
    }
    if ((this.fails.get(email)?.length ?? 0) >= MAX_FAILS)
      throw new HttpException('Забагато спроб. Спробуйте за 15 хвилин', 429);
  }
}
