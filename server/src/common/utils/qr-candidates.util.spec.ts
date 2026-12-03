import { Order_status, Post_status, Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { OrderService } from 'src/api/order/order.service';
import { PostService } from 'src/api/post/post.service';
import { pickQrCandidate } from './qr-candidates.util';

/**
 * BIR XIL QR KODLI BUYURTMALAR (2026-12-03 audit, data-4).
 *
 * `order.qr_code_token` noyob emas. Avval skan qidiruvlari ixtiyoriy bitta
 * qatorni olardi: kuryer o'z posilkasini "sizga tegishli emas" deb qabul
 * qila olmasdi, admin skanida boshqa buyurtma ochilib qolardi.
 */

type Row = { id: string; order_number: number; [k: string]: unknown };
const o = (n: number, extra: Record<string, unknown> = {}): Row => ({
  id: `o-${n}`,
  order_number: 100000 + n,
  ...extra,
});

describe('pickQrCandidate', () => {
  it("nomzod yo'q — null, bitta — o'zi", () => {
    expect(pickQrCandidate([], () => 0)).toBeNull();
    expect(pickQrCandidate([o(1)], () => 5)).toMatchObject({ id: 'o-1' });
  });

  it('eng yaxshi darajadagi yagona nomzod tanlanadi', () => {
    const r = pickQrCandidate(
      [o(1, { r: 2 }), o(2, { r: 0 }), o(3, { r: 1 })],
      (c) => c.r as number,
    );
    expect(r).toMatchObject({ id: 'o-2' });
  });

  it('eng yaxshi darajada tenglik — 409 va buyurtma raqamlari', () => {
    expect(() => pickQrCandidate([o(1), o(2)], () => 0)).toThrow(
      /#100001, #100002/,
    );
    try {
      pickQrCandidate([o(1), o(2)], () => 0);
    } catch (e) {
      expect((e as { getStatus: () => number }).getStatus()).toBe(409);
    }
  });

  it("ruxsat etilgan darajada tenglik bo'lsa — birinchisi (eng yangisi)", () => {
    expect(
      pickQrCandidate([o(1), o(2)], () => 2, { tieAllowedFromRank: 2 }),
    ).toMatchObject({ id: 'o-1' });
  });
});

describe('OrderService.findByQrCode — takrorlangan QR', () => {
  const ADMIN = { id: 'a-1', role: Roles.ADMIN } as JwtPayload;
  const make = (rows: unknown[]) => {
    const svc = Object.create(OrderService.prototype) as OrderService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      orderRepo: { find: jest.fn().mockResolvedValue(rows) },
      userRepo: { findOne: jest.fn() },
    });
    return svc;
  };

  it('jarayondagi buyurtma yopilganidan ustun', async () => {
    const res = (await make([
      o(1, { status: Order_status.CLOSED, user_id: 'm-1' }),
      o(2, { status: Order_status.RECEIVED, user_id: 'm-2' }),
    ]).findByQrCode('t', ADMIN)) as { data: { id: string } };
    expect(res.data.id).toBe('o-2');
  });

  it('ikkita jarayondagi buyurtma — taxmin qilinmaydi, 409', async () => {
    await expect(
      make([
        o(1, { status: Order_status.RECEIVED, user_id: 'm-1' }),
        o(2, { status: Order_status.WAITING, user_id: 'm-2' }),
      ]).findByQrCode('t', ADMIN),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("do'kon uchun faqat o'z buyurtmasi qoladi — to'qnashuv yo'qoladi", async () => {
    const res = (await make([
      o(1, { status: Order_status.RECEIVED, user_id: 'm-other' }),
      o(2, { status: Order_status.WAITING, user_id: 'm-own' }),
    ]).findByQrCode('t', {
      id: 'm-own',
      role: Roles.MARKET,
    } as JwtPayload)) as {
      data: { id: string };
    };
    expect(res.data.id).toBe('o-2');
  });
});

describe('OrderService.findByQrTokenForCourier — takrorlangan QR', () => {
  const COURIER = { id: 'c-1', role: Roles.COURIER } as JwtPayload;
  it("kuryerning o'z (WAITING) buyurtmasi tanlanadi", async () => {
    const qb: Record<string, jest.Mock> = {};
    for (const m of ['leftJoinAndSelect', 'where', 'orderBy', 'take'])
      qb[m] = jest.fn(() => qb);
    qb.getMany = jest
      .fn()
      .mockResolvedValue([
        o(1, { status: Order_status.WAITING, post: { courier_id: 'c-other' } }),
        o(2, { status: Order_status.WAITING, post: { courier_id: 'c-1' } }),
      ]);
    const svc = Object.create(OrderService.prototype) as OrderService;
    Object.assign(svc as unknown as Record<string, unknown>, {
      orderRepo: { createQueryBuilder: jest.fn(() => qb) },
    });
    const res = (await svc.findByQrTokenForCourier('t', COURIER)) as {
      data: { id: string; belongs_to_me: boolean; can_act: boolean };
    };
    expect(res.data).toMatchObject({
      id: 'o-2',
      belongs_to_me: true,
      can_act: true,
    });
  });
});

describe('PostService.receiveOrderByQrTokenForCourier — takrorlangan QR', () => {
  it("kuryerning jo'natilgan pochtasidagi buyurtma qabul qilinadi", async () => {
    const svc = Object.create(PostService.prototype) as PostService;
    const receive = jest.fn(async (locate: (m: unknown) => Promise<unknown>) =>
      locate({ findOne: jest.fn().mockResolvedValue({ id: 'WRONG' }) }),
    );
    Object.assign(svc as unknown as Record<string, unknown>, {
      orderRepo: {
        find: jest
          .fn()
          .mockResolvedValue([
            o(1, {
              post_id: 'p-x',
              post: { courier_id: 'c-other', status: Post_status.SENT },
            }),
            o(2, {
              post_id: 'p-1',
              post: { courier_id: 'c-1', status: Post_status.SENT },
            }),
          ]),
      },
      receiveSingleOrderForCourier: receive,
    });
    const located = await svc.receiveOrderByQrTokenForCourier('t', {
      id: 'c-1',
      role: Roles.COURIER,
    } as JwtPayload);
    expect(located).toMatchObject({ id: 'o-2', post_id: 'p-1' });
  });
});
