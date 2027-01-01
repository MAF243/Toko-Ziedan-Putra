import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  OnModuleInit,
} from '@nestjs/common';
import { hash, verify, argon2id } from 'argon2';
import { Database } from '../database';
import type { LoginDto, RegisterDto } from './auth.dto';
import { secret } from '../security/crypto';
export const passwordOptions = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;
export const publicUser = { id: true, email: true, displayName: true } as const;
@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';
  constructor(private readonly db: Database) {}
  async onModuleInit() {
    this.dummyHash = await hash(secret(), passwordOptions);
  }
  async register(dto: RegisterDto, requestId: string) {
    const passwordHash = await hash(dto.password, passwordOptions);
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email,
            displayName: dto.displayName,
            passwordHash,
          },
          select: publicUser,
        });
        await tx.auditLog.create({
          data: { action: 'auth.register', actorUserId: user.id, requestId },
        });
        return user;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException();
      throw error;
    }
  }
  async login(dto: LoginDto, requestId: string) {
    const user = await this.db.user.findUnique({ where: { email: dto.email } });
    const valid = await verify(
      user?.passwordHash ?? this.dummyHash,
      dto.password,
    );
    await this.db.auditLog.create({
      data: {
        action:
          valid && user?.status === 'ACTIVE'
            ? 'auth.login_success'
            : 'auth.login_failure',
        actorUserId: valid ? user?.id : undefined,
        requestId,
      },
    });
    if (!valid || !user || user.status !== 'ACTIVE')
      throw new UnauthorizedException();
    return { id: user.id, email: user.email, displayName: user.displayName };
  }
  async me(userId: string) {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: publicUser,
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
