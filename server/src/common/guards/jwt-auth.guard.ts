import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { DataSource } from 'typeorm';
import config from 'src/config';
import { Status } from 'src/common/enums';
import { UserEntity } from 'src/core/entity/users.entity';
import { JwtPayload } from 'src/common/utils/types/user.type';

/**
 * Foydalanuvchi holati keshda qancha turadi.
 *
 * ⚠️ Kesh — har so'rovda bazaga bormaslik uchun. Bloklash, o'chirish yoki
 * rol o'zgarishi eng ko'pi shuncha vaqtda kuchga kiradi (avval — token
 * muddati tugaguncha, ~1 kun).
 */
export const USER_STATE_TTL_MS = 30_000;

type UserState = {
  exists: boolean;
  role?: string;
  status?: string;
  expiresAt: number;
};

const userStateCache = new Map<string, UserState>();

/** Testlar va foydalanuvchi holati o'zgarganda keshni tozalash uchun. */
export function invalidateUserState(userId?: string) {
  if (userId) userStateCache.delete(userId);
  else userStateCache.clear();
}

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req: Request = context.switchToHttp().getRequest();
    const authHeader = req.headers?.authorization;

    if (!authHeader) {
      throw new NotFoundException('Authorization header not found');
    }

    const [bearer, token] = authHeader.split(' ');

    if (bearer !== 'Bearer' || !token) {
      throw new UnauthorizedException('Invalid authorization format');
    }

    let user: JwtPayload;
    try {
      user = this.jwtService.verify<JwtPayload>(token, {
        secret: config.ACCESS_TOKEN_KEY, // or replace with ConfigService
      });
    } catch (err) {
      throw new UnauthorizedException('Invalid or expired token');
    }

    /**
     * ⚠️ TOKEN TO'G'RI BO'LISHI YETARLI EMAS (2026-12-03 audit, security-9).
     *
     * Avval guard faqat imzoni tekshirardi. Xodim bloklansa, o'chirilsa yoki
     * lavozimi pasaytirilsa ham, uning qo'lidagi token muddati tugaguncha
     * (~1 kun) ishlayverardi: ishdan bo'shatilgan kuryer yoki admin shu
     * vaqt ichida kassadan pul chiqarishi, buyurtmalarni o'zgartirishi
     * mumkin edi. `refresh` bu holatlarni allaqachon tekshirardi — endi
     * har so'rov ham tekshiradi.
     */
    const state = await this.loadUserState(user?.id);
    if (!state.exists) {
      throw new UnauthorizedException('User not found or deleted');
    }
    if (state.status === Status.INACTIVE) {
      throw new UnauthorizedException('You have been blocked by superadmin');
    }
    if (state.role && user.role && state.role !== user.role) {
      // Rol o'zgargan — eski token eski huquqlar bilan ishlamasin.
      throw new UnauthorizedException('Role changed, please sign in again');
    }

    req.user = user;
    return true;
  }

  private async loadUserState(userId?: string): Promise<UserState> {
    if (!userId) return { exists: false, expiresAt: 0 };
    const now = Date.now();
    const cached = userStateCache.get(userId);
    if (cached && cached.expiresAt > now) return cached;

    const row = await this.dataSource.getRepository(UserEntity).findOne({
      where: { id: userId, is_deleted: false },
      select: ['id', 'role', 'status'],
    });
    const state: UserState = row
      ? {
          exists: true,
          role: row.role,
          status: row.status,
          expiresAt: now + USER_STATE_TTL_MS,
        }
      : { exists: false, expiresAt: now + USER_STATE_TTL_MS };
    userStateCache.set(userId, state);
    // Kesh cheksiz o'smasin (juda ko'p foydalanuvchi bo'lsa eskilarini tashlaymiz).
    if (userStateCache.size > 10_000) {
      for (const [k, v] of userStateCache) {
        if (v.expiresAt <= now) userStateCache.delete(k);
      }
    }
    return state;
  }
}
