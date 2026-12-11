import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import config from 'src/config';

/**
 * `FEATURE_HIDE_AI_PRICING` yoqiq bo'lsa AI narxi/xarajati ko'rinadigan
 * marshrutlar (`ai-usage/*`, `ai-balance/*`) umuman yo'qdek 404 qaytaradi —
 * hech bir rol (superadmin ham) narx, balans yoki real xarajatni ololmaydi.
 * O'chiq (sukut, Beepost): o'tkazadi, qolgan guardlar avvalgidek ishlaydi.
 */
@Injectable()
export class AiPricingVisibleGuard implements CanActivate {
  canActivate(): boolean {
    if (config.FEATURE_HIDE_AI_PRICING) {
      throw new NotFoundException();
    }
    return true;
  }
}
