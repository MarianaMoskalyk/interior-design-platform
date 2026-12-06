import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  parseLogin,
  parsePasswordChange,
  parseRegister,
} from './auth-input.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FAILS = 10;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const WRONG = 'Неправильна пошта або пароль';
export const BLOCKED = 'Акаунт заблоковано. Зверніться до адміністратора';

const select = { id: true, name: true, email: true, role: true } as const;

/** Змінюється разом із паролем, тому старі сеанси перестають діяти. */
const stamp = (password_hash: string) =>
  createHash('sha256').update(password_hash).digest('hex').slice(0, 32);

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
    this.countAttempt(email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = await verifyPassword(
      password,
      user?.password_hash ?? (await this.dummyHash),
    );
    if (!user || !ok) throw new UnauthorizedException(WRONG);
    this.fails.delete(email);
    // Лише після правильного пароля: інакше видно, що така пошта є.
    if (user.blocked) throw new ForbiddenException(BLOCKED);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  rename(id: string, name: string): Promise<SessionUser> {
    return this.prisma.user.update({ where: { id }, data: { name }, select });
  }

  async changePassword(
    id: string,
    { current, password }: ReturnType<typeof parsePasswordChange>,
  ): Promise<SessionUser> {
    const confirmed = await this.confirm(id, current);
    const password_hash = await hashPassword(password);
    // Якщо пароль щойно змінили з іншого місця, підтвердження вже не дійсне.
    const { count } = await this.prisma.user.updateMany({
      where: { id, password_hash: confirmed },
      data: { password_hash },
    });
    if (!count) throw new ConflictException('Пароль уже змінено. Увійдіть знову');
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select });
  }

  /** Разом з акаунтом база видаляє його проєкти. */
  async remove(id: string, current: string) {
    const confirmed = await this.confirm(id, current);
    const { count } = await this.prisma.user.deleteMany({
      where: { id, password_hash: confirmed },
    });
    if (!count) throw new ConflictException('Пароль уже змінено. Увійдіть знову');
  }

  /** Повертає підтверджений хеш. 400, а не 401: сеанс лишається дійсним. */
  private async confirm(id: string, current: string) {
    const key = `confirm:${id}`;
    this.countAttempt(key);
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new UnauthorizedException('Увійдіть в акаунт');
    if (!(await verifyPassword(current, user.password_hash)))
      throw new BadRequestException('Неправильний поточний пароль');
    this.fails.delete(key);
    return user.password_hash;
  }

  async token(user: SessionUser) {
    const { password_hash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    return this.jwt.signAsync({ sub: user.id, stamp: stamp(password_hash) });
  }

  /** null — сеансу немає, він минув або користувача видалено. */
  async userByToken(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;
    let data: { sub?: unknown; stamp?: unknown };
    try {
      data = await this.jwt.verifyAsync<typeof data>(token);
    } catch {
      return null;
    }
    if (typeof data.sub !== 'string') return null;
    const row = await this.prisma.user.findUnique({
      where: { id: data.sub },
      select: { ...select, password_hash: true, blocked: true },
    });
    // Блокування завершує й уже відкриті сеанси.
    if (!row || row.blocked || data.stamp !== stamp(row.password_hash))
      return null;
    const { password_hash: _hash, blocked: _blocked, ...user } = row;
    return user;
  }

  private countAttempt(key: string) {
    this.checkLimit(key);
    // Спробу записуємо до перевірки, щоб паралельні запити не обійшли межу.
    this.fails.set(key, [...(this.fails.get(key) ?? []), Date.now()]);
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
