import { LdgWebhookService } from './ldg-webhook.service';
import * as sig from './utils/ldg-signature.util';

/**
 * ⚠️ 2026-12-03 audit:
 *  - integrations-10: takror tekshiruvi imzodan OLDIN, barcha qatorlar
 *    bo'yicha ishlardi — imzo xatosi bilan rad etilgan birinchi urinish
 *    keyingi TO'G'RI urinishlarni "allaqachon ishlangan" deb tashlardi.
 *  - integrations-5: imzosiz so'rovning to'liq tanasi jurnalga yozilardi.
 */

function build(verifyValid: boolean) {
  jest
    .spyOn(sig, 'verifyLdgSignature')
    .mockReturnValue({
      valid: verifyValid,
      reason: verifyValid ? undefined : 'bad',
    } as never);
  const svc = Object.create(LdgWebhookService.prototype) as LdgWebhookService;
  const saved: Array<Record<string, unknown>> = [];
  const logRepo = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((x: Record<string, unknown>) => ({ ...x })),
    save: jest.fn(async (x: Record<string, unknown>) => {
      saved.push(x);
      return x;
    }),
  };
  Object.assign(svc as unknown as Record<string, unknown>, {
    configRepo: {
      findOne: jest.fn().mockResolvedValue({
        webhook_secret: 's',
        webhook_secret_previous: null,
        is_active: true,
        webhook_enabled: true,
      }),
    },
    logRepo,
    logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
  });
  return { svc, logRepo, saved };
}

const body = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    delivery_id: 'd-1',
    type: 'webhook.test',
    id: 'e-1',
    ...extra,
  });

describe('LdgWebhookService.process() — takror va imzo', () => {
  afterEach(() => jest.restoreAllMocks());

  it("takror tekshiruvi faqat imzosi to'g'ri qatorlarni hisobga oladi", async () => {
    const { svc, logRepo } = build(true);
    await svc.process({
      rawBody: body(),
      signatureHeader: 'x',
      deliveryIdHeader: 'd-1',
      eventTypeHeader: 'webhook.test',
    } as never);
    expect(logRepo.findOne).toHaveBeenCalledWith({
      where: { delivery_id: 'd-1', signature_valid: true },
    });
  });

  it("imzosi xato so'rovning faqat qisqa parchasi saqlanadi", async () => {
    const { svc, saved } = build(false);
    const raw = body({ junk: 'x'.repeat(50_000) });
    const res = await svc.process({
      rawBody: raw,
      signatureHeader: 'x',
      deliveryIdHeader: 'd-1',
      eventTypeHeader: 'webhook.test',
    } as never);
    expect(res.http_status).toBe(401);
    expect(JSON.stringify(saved[0].raw_payload).length).toBeLessThan(3_000);
    expect(saved[0].raw_payload).toMatchObject({ _truncated: true });
  });
});
