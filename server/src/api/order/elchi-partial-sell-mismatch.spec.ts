/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import { OrderService } from './order.service';
import { Order_status } from 'src/common/enums';

/**
 * QISMAN SOTUV — NARX PASAYISHI NOMUVOFIQLIK DEB BELGILANADI (vaqtinchalik chora).
 *
 * Elchi qisman sotuvda asl buyurtma narxini kamaytiradi va qolgan mol uchun
 * ALOHIDA bola buyurtma ochadi — PCS bola haqida bilmaydi. Ilgari narx
 * pasayishi JIMGINA qabul qilinardi (faqat izoh). Endi sotuv baribir o'tadi,
 * LEKIN `kind:'mismatch'` qaytariladi -> chaqiruvchi shipment.mismatch_at
 * qo'yadi -> admin "Nomuvofiqlik" filtrida ko'rinadi.
 */
function buildSvc(totalPrice: number) {
  const svc: any = Object.create(OrderService.prototype);
  svc.orderRepo = {
    findOne: jest.fn().mockResolvedValue({
      id: 'o-1',
      order_number: 42,
      status: Order_status.WAITING,
      total_price: totalPrice,
    }),
    update: jest.fn().mockResolvedValue(undefined),
  };
  svc.logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  // acceptElchiPriceChange o'z DB ishini qiladi — bu yerda qaror mantig'ini
  // sinaymiz, shuning uchun mock.
  svc.acceptElchiPriceChange = jest.fn().mockResolvedValue('');
  svc.sellOrder = jest.fn().mockResolvedValue(undefined);
  svc.logElchiMismatch = jest.fn();
  return svc;
}

describe('OrderService — Elchi qisman sotuv: narx pasayishi = mismatch', () => {
  it('narx PASAYDI (180000 -> 90000) -> sotiladi, LEKIN kind=mismatch', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
    });
    expect(svc.sellOrder).toHaveBeenCalledTimes(1); // sotuv baribir o'tadi
    expect(res.kind).toBe('mismatch');
    expect(res.reason).toMatch(/pasaytirdi/);
    expect(res.reason).toMatch(/kuzatilmagan/);
  });

  it('narx o`zgarmadi (180000 -> 180000) -> applied', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 180000, {
      totalPrice: 180000,
    });
    expect(res.kind).toBe('applied');
  });

  it('narx KO`TARILDI (180000 -> 200000) -> applied (pasayish emas)', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 200000, {
      totalPrice: 200000,
    });
    expect(res.kind).toBe('applied');
  });

  it('remote narx berilmagan -> applied (pasayish aniqlanmaydi)', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 180000);
    expect(res.kind).toBe('applied');
  });
});

describe('OrderService — Elchi qisman sotuv E6: Elchi o‘zi aytadi', () => {
  it('`partial` bilan narx pasaydi -> applied (nomuvofiqlik YO‘Q), asl narx saqlanadi, izohda qolgan qism', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
      partial: { remainingTotalPrice: 90000, remainingShipmentId: '561' },
    });
    expect(res.kind).toBe('applied');
    expect(svc.orderRepo.update).toHaveBeenCalledWith(
      { id: 'o-1' },
      { original_total_price: 180000 },
    );
    const [, , sellDto] = svc.sellOrder.mock.calls[0];
    expect(sellDto.comment).toMatch(/qisman sotdi/);
    expect(sellDto.comment).toMatch(/#561/);
  });

  it('narx tushirib sotuv (`remainingShipmentId: null`) -> applied, izohda «narxni pasaytirib»', async () => {
    const svc = buildSvc(180000);
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 150000, {
      totalPrice: 150000,
      partial: { remainingTotalPrice: 0, remainingShipmentId: null },
    });
    expect(res.kind).toBe('applied');
    const [, , sellDto] = svc.sellOrder.mock.calls[0];
    expect(sellDto.comment).toMatch(/narxni pasaytirib/);
  });

  it('belgisiz (solishtiruv GET), lekin qolgan qism bolasi BOR -> qisman sotuv deb tanilib applied', async () => {
    const svc = buildSvc(180000);
    svc.dataSource = {
      query: jest
        .fn()
        .mockResolvedValue([
          { total_price: '90000', elchi_shipment_id: '561' },
        ]),
    };
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
    });
    expect(res.kind).toBe('applied');
    expect(svc.dataSource.query.mock.calls[0][1]).toEqual(['o-1']);
  });

  it('belgisiz va bola YO‘Q -> avvalgidek mismatch', async () => {
    const svc = buildSvc(180000);
    svc.dataSource = { query: jest.fn().mockResolvedValue([]) };
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
    });
    expect(res.kind).toBe('mismatch');
  });

  it('narx PASAYMAGAN (to‘liq sotuv), GET esa eski bola bilan `partial` beradi -> izohda soxta «qolgan qism» yo‘q', async () => {
    const svc = buildSvc(100000);
    svc.dataSource = { query: jest.fn() };
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 100000, {
      totalPrice: 100000,
      partial: { remainingTotalPrice: 200000, remainingShipmentId: '561' },
    });
    expect(res.kind).toBe('applied');
    const [, , sellDto] = svc.sellOrder.mock.calls[0];
    expect(sellDto.comment).not.toMatch(/qolgan qism|#561|narxni pasaytirib/);
    expect(svc.orderRepo.update).not.toHaveBeenCalled();
    expect(svc.dataSource.query).not.toHaveBeenCalled();
  });

  it('qayta urinish: narx birinchi urinishda tushirilgan, asl narx saqlangan -> izohda qolgan qism qoladi', async () => {
    const svc = buildSvc(90000);
    svc.orderRepo.findOne.mockResolvedValue({
      id: 'o-1',
      status: Order_status.WAITING,
      total_price: 90000,
      original_total_price: 180000,
    });
    const res = await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
      partial: { remainingTotalPrice: 90000, remainingShipmentId: '561' },
    });
    expect(res.kind).toBe('applied');
    const [, , sellDto] = svc.sellOrder.mock.calls[0];
    expect(sellDto.comment).toMatch(/qolgan qism.*#561/);
  });

  it('asl narx ALLAQACHON saqlangan (qayta urinish) -> ustidan yozilmaydi', async () => {
    const svc = buildSvc(180000);
    svc.orderRepo.findOne.mockResolvedValue({
      id: 'o-1',
      status: Order_status.WAITING,
      total_price: 180000,
      original_total_price: 250000,
    });
    await svc.markDeliveredByElchi('o-1', 'courier-1', 90000, {
      totalPrice: 90000,
      partial: { remainingTotalPrice: 90000, remainingShipmentId: '561' },
    });
    expect(svc.orderRepo.update).not.toHaveBeenCalledWith(
      { id: 'o-1' },
      expect.objectContaining({ original_total_price: expect.anything() }),
    );
  });
});
