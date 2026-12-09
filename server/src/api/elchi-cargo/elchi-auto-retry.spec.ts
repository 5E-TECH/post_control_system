/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { ConflictException } from '@nestjs/common';
import { ElchiShipmentService } from './elchi-shipment.service';

/**
 * AUTO-RETRY — jo'natilmagan (elchi_shipment_id IS NULL) posilkalar qayta
 * jo'natiladi (E2E integratsiya P0). LDG'da bor edi, Elchida yo'q edi:
 * 502/tarmoq uzilishi -> posilka abadiy yuborilmasdi, hech kim yetkazmasdi.
 */
function buildSvc(over: {
  config?: any;
  shipments?: any[];
  /** Qatorsiz yetim buyurtmalar (Elchi pochtasida, `elchi_shipment` yo'q). */
  orphans?: any[];
  createImpl?: jest.Mock;
}) {
  const svc: any = Object.create(ElchiShipmentService.prototype);
  svc.configRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue(
        over.config === undefined
          ? { id: 'cfg', is_active: true, elchi_courier_user_id: 'c-elchi' }
          : over.config,
      ),
  };
  const qb: any = {
    leftJoin: jest.fn(() => qb),
    where: () => qb,
    andWhere: jest.fn(() => qb),
    orderBy: () => qb,
    addOrderBy: () => qb,
    take: () => qb,
    getMany: () => Promise.resolve(over.shipments ?? []),
  };
  svc.shipmentRepo = { createQueryBuilder: () => qb };
  const orphanQb: any = {
    innerJoin: jest.fn(() => orphanQb),
    leftJoin: jest.fn(() => orphanQb),
    select: () => orphanQb,
    where: jest.fn(() => orphanQb),
    andWhere: jest.fn(() => orphanQb),
    orderBy: () => orphanQb,
    limit: () => orphanQb,
    getMany: () => Promise.resolve(over.orphans ?? []),
  };
  svc.orderRepo = { createQueryBuilder: () => orphanQb };
  svc.orphanQb = orphanQb;
  svc.createShipmentForOrder =
    over.createImpl ?? jest.fn().mockResolvedValue({ id: 's' });
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  svc.qb = qb;
  return svc;
}

describe('ElchiShipmentService — autoRetryUnsentShipments', () => {
  it('sozlama eng eski qatordan o‘qiladi (takroriy bo‘sh qator olinmaydi)', async () => {
    const svc = buildSvc({});
    await svc.autoRetryUnsentShipments();
    expect(svc.configRepo.findOne).toHaveBeenCalledWith({
      where: {},
      order: { created_at: 'ASC' },
    });
  });

  it("master kalit o'chirilgan -> hech narsa qilinmaydi", async () => {
    const svc = buildSvc({ config: { is_active: false } });
    const res = await svc.autoRetryUnsentShipments();
    expect(res.retried).toBe(0);
    expect(svc.createShipmentForOrder).not.toHaveBeenCalled();
  });

  it('jo`natilmagan posilkalar qayta jo`natiladi (har biriga createShipmentForOrder)', async () => {
    const create = jest.fn().mockResolvedValue({ id: 's' });
    const svc = buildSvc({
      shipments: [{ order_id: 'o-1' }, { order_id: 'o-2' }],
      createImpl: create,
    });
    const res = await svc.autoRetryUnsentShipments();
    expect(res).toMatchObject({ retried: 2, success: 2, failed: 0 });
    expect(create).toHaveBeenCalledWith('o-1');
    expect(create).toHaveBeenCalledWith('o-2');
  });

  it('bittasi yiqilsa navbat BLOKLANMAYDI (failed sanaladi)', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce({ id: 's' })
      .mockRejectedValueOnce(new Error('Elchi 502'));
    const svc = buildSvc({
      shipments: [{ order_id: 'o-1' }, { order_id: 'o-2' }],
      createImpl: create,
    });
    const res = await svc.autoRetryUnsentShipments();
    expect(res).toMatchObject({ retried: 2, success: 1, failed: 1 });
    expect(create).toHaveBeenCalledTimes(2); // ikkinchisi ham urinildi
  });

  /**
   * POCHTA BOSHQA KURYERGA O'TKAZILGAN (2026-12-08). Jo'natish
   * muvaffaqiyatsiz bo'lib, pochta oddiy kuryerga berilgan bo'lsa, auto-retry
   * uni Elchi'ga qayta yubormasligi kerak — aks holda ikki kuryer bitta
   * buyurtmani yetkazadi.
   */
  it('faqat pochtasi HALI Elchi kuryerida turgan buyurtmalar olinadi', async () => {
    const svc = buildSvc({ shipments: [] });
    await svc.autoRetryUnsentShipments();
    expect(svc.qb.leftJoin).toHaveBeenCalledWith('o.post', 'p');
    expect(svc.qb.andWhere).toHaveBeenCalledWith(
      'p.courier_id = :elchiCourier',
      { elchiCourier: 'c-elchi' },
    );
  });

  /**
   * qabul-1 (P0) + koordinator review nit: `sendPost` qatorni oldindan
   * yaratadi va fon tsikli uni shu paytda yuboryapti bo'lishi mumkin.
   * Ilgari hali urinilmagan qator 15 daqiqa kutardi; endi u darhol olinadi,
   * ikki marta ketmasligini jarayon ichidagi in-flight to'plami ta'minlaydi.
   */
  it('hali urinilmagan YANGI qator kutmasdan olinadi (15 daqiqalik oyna yo‘q)', async () => {
    const svc = buildSvc({ shipments: [] });
    await svc.autoRetryUnsentShipments();
    const conds = svc.qb.andWhere.mock.calls.map((c: any[]) => String(c[0]));
    expect(conds.some((c: string) => c.includes('graceBefore'))).toBe(false);
  });

  it('fon tsikli HOZIR yuborayotgan buyurtma auto-retry’da o‘tkazib yuboriladi (xato sanalmaydi)', async () => {
    const create = jest.fn().mockResolvedValue({ id: 's' });
    const svc = buildSvc({
      shipments: [{ order_id: 'o-busy' }, { order_id: 'o-2' }],
      createImpl: create,
    });
    svc.inFlightOrderIds().add('o-busy');

    const res = await svc.autoRetryUnsentShipments();

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith('o-2');
    expect(res).toMatchObject({ success: 1, failed: 0 });
  });

  /**
   * qabul-1 (P0) — XAVFSIZLIK TO'RI. Restart oldingi kod bilan qator
   * yaratilmay qolgan buyurtma (Elchi pochtasida, «Yo'lda», boshqaruv
   * Elchi'ga o'tmagan) ham topiladi va jo'natiladi.
   */
  it('qatorsiz YETIM buyurtma ham topiladi va jo`natiladi', async () => {
    const create = jest.fn().mockResolvedValue({ id: 's' });
    const svc = buildSvc({
      orphans: [{ id: 'o-orphan' }],
      shipments: [{ order_id: 'o-1' }],
      createImpl: create,
    });
    const res = await svc.autoRetryUnsentShipments();
    expect(res).toMatchObject({ retried: 2, success: 2, failed: 0 });
    expect(create).toHaveBeenCalledWith('o-orphan');
    expect(create).toHaveBeenCalledWith('o-1');

    // Faqat Elchi kuryeridagi, «Yo'lda», boshqaruvi o'tmagan, qatorsiz.
    expect(svc.orphanQb.where).toHaveBeenCalledWith(
      'p.courier_id = :elchiCourier',
      { elchiCourier: 'c-elchi' },
    );
    const conds = svc.orphanQb.andWhere.mock.calls.map((c: any[]) => c[0]);
    expect(conds).toEqual(
      expect.arrayContaining([
        'o.status = :onTheRoad',
        'o.control_owner IS NULL',
        's.id IS NULL',
        'COALESCE(p.courier_assigned_at, p.created_at) > :orphanSince',
      ]),
    );
    /**
     * Koordinator review SF11: oyna POCHTA jo'natilgan vaqti bo'yicha —
     * buyurtmaning `updated_at` i istalgan tegishda yangilanadi va eski
     * buyurtmani oynaga qaytarardi.
     */
    expect(conds.some((c: string) => c.includes('o.updated_at'))).toBe(false);
    // Integratsiyadan oldingi eski buyurtmalar tegilmaydi: oyna 7 kun.
    const windowCall = svc.orphanQb.andWhere.mock.calls.find(
      (c: any[]) =>
        c[0] === 'COALESCE(p.courier_assigned_at, p.created_at) > :orphanSince',
    );
    const since = windowCall[1].orphanSince;
    expect(Date.now() - since).toBeGreaterThanOrEqual(7 * 24 * 60 * 60_000);
    expect(Date.now() - since).toBeLessThan(7 * 24 * 60 * 60_000 + 60_000);
  });

  it('vakil-kuryer biriktirilmagan -> hech narsa qilinmaydi', async () => {
    const svc = buildSvc({ config: { is_active: true } });
    const res = await svc.autoRetryUnsentShipments();
    expect(res.retried).toBe(0);
    expect(svc.createShipmentForOrder).not.toHaveBeenCalled();
  });
});

/**
 * Koordinator review nit — in-flight to'plami: fon tsikli, auto-retry va
 * qo'lda qayta jo'natish ayni buyurtmani BIR VAQTDA Elchi'ga yubormaydi.
 */
describe('createShipmentForOrder — in-flight himoyasi', () => {
  function guarded() {
    const svc: any = Object.create(ElchiShipmentService.prototype);
    let release: (v: unknown) => void = () => undefined;
    svc.sendShipmentForOrder = jest.fn(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    return { svc, release: (v: unknown) => release(v) };
  }

  it('ayni buyurtma parallel ikkinchi marta yuborilmaydi (409), tugagach yana mumkin', async () => {
    const { svc, release } = guarded();

    const first = svc.createShipmentForOrder('o-1');
    await expect(svc.createShipmentForOrder('o-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(svc.sendShipmentForOrder).toHaveBeenCalledTimes(1);

    release({ id: 's-1' });
    await expect(first).resolves.toEqual({ id: 's-1' });
    expect(svc.inFlightOrderIds().has('o-1')).toBe(false);
  });

  it('jo‘natish yiqilsa ham buyurtma to‘plamdan chiqadi', async () => {
    const svc: any = Object.create(ElchiShipmentService.prototype);
    svc.sendShipmentForOrder = jest
      .fn()
      .mockRejectedValue(new Error('Elchi 502'));

    await expect(svc.createShipmentForOrder('o-1')).rejects.toThrow(
      'Elchi 502',
    );
    expect(svc.inFlightOrderIds().has('o-1')).toBe(false);
  });

  it('boshqa buyurtmalar bir-birini to‘smaydi', async () => {
    const { svc, release } = guarded();
    const first = svc.createShipmentForOrder('o-1');
    svc.sendShipmentForOrder.mockResolvedValueOnce({ id: 's-2' });

    await expect(svc.createShipmentForOrder('o-2')).resolves.toEqual({
      id: 's-2',
    });
    release({ id: 's-1' });
    await first;
  });
});
