/// <reference types="jest" />
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PostService } from './post.service';
import { PostEntity } from 'src/core/entity/post.entity';
import { OrderEntity } from 'src/core/entity/order.entity';
import { UserEntity } from 'src/core/entity/users.entity';
import { CourierRegionEntity } from 'src/core/entity/courier-region.entity';
import { RegionEntity } from 'src/core/entity/region.entity';
import { ActivityLogService } from '../activity-log/activity-log.service';
import { LdgShipmentService } from '../ldg-cargo/ldg-shipment.service';
import { ElchiShipmentService } from '../elchi-cargo/elchi-shipment.service';
import { BotService } from '../bots/notify-bot/bot.service';
import { MarketplaceSyncService } from '../marketplace/marketplace-sync.service';
import { Order_status, Post_status } from 'src/common/enums';

/**
 * qabul-1 (P0) + qop-3 — pochtani Elchi kuryeriga jo'natish.
 *
 *   1. Darvoza (integratsiya, kuryer, tuman, mijoz) yozuvlardan OLDIN —
 *      o'tmasa pochta umuman jo'natilmaydi (rollback, «Yo'lda» yo'q).
 *   2. Har buyurtmaning `elchi_shipment` qatori pochta bilan BIR
 *      tranzaksiyada (commit'dan OLDIN) yaratiladi — fon tsikli to'xtasa ham
 *      auto-retry qolganini yuboradi.
 */
describe('PostService.sendPost — Elchi kuryeri (qabul-1, qop-3)', () => {
  let service: PostService;
  let dataSource: { createQueryRunner: jest.Mock };
  let elchi: {
    assertPostDispatchable: jest.Mock;
    prepareShipmentRows: jest.Mock;
    createShipmentForOrder: jest.Mock;
  };
  /** Chaqiruvlar tartibi — "nima nimadan oldin" ni tekshirish uchun. */
  let calls: string[];

  const orders = () => [
    {
      id: 'o-1',
      post_id: 'post-new',
      status: Order_status.RECEIVED,
      total_price: 100000,
      customer: { name: 'Ali', phone_number: '+998901234567' },
    },
    {
      id: 'o-2',
      post_id: 'post-new',
      status: Order_status.RECEIVED,
      total_price: 50000,
      customer: { name: 'Vali', phone_number: '90-123' },
    },
  ];

  const makeQueryRunner = (courier: Record<string, unknown>) => {
    const manager: any = {
      findOne: jest.fn((Entity: unknown) => {
        if (Entity === PostEntity) {
          // 1-chi: asl NEW pochta; oxirgisi — jo'natilgan pochta (natija).
          return Promise.resolve({
            id: 'post-new',
            status: Post_status.NEW,
            region_id: 'r-1',
          });
        }
        if (Entity === UserEntity) return Promise.resolve(courier);
        return Promise.resolve(null);
      }),
      find: jest.fn((Entity: unknown, opts: any) => {
        if (Entity === OrderEntity && opts?.where?.id) {
          return Promise.resolve(orders());
        }
        return Promise.resolve([]); // asl pochtada buyurtma qolmadi
      }),
      create: jest.fn((_e: unknown, data: any) => ({ ...data })),
      save: jest.fn((entity: any) => {
        if (entity && entity.status === Order_status.ON_THE_ROAD) {
          calls.push(`save-order:${entity.id}`);
        }
        if (entity && !entity.id) entity.id = 'post-sent';
        return Promise.resolve(entity);
      }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const qr = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(() => {
        calls.push('commit');
      }),
      rollbackTransaction: jest.fn(() => {
        calls.push('rollback');
      }),
      release: jest.fn(),
      manager,
    };
    return { qr, manager };
  };

  beforeEach(async () => {
    calls = [];
    dataSource = { createQueryRunner: jest.fn() };
    elchi = {
      assertPostDispatchable: jest.fn(() => {
        calls.push('gate');
        return Promise.resolve({ id: 'cfg' });
      }),
      prepareShipmentRows: jest.fn(() => {
        calls.push('prepare-rows');
        return Promise.resolve();
      }),
      createShipmentForOrder: jest.fn(() => {
        calls.push('dispatch');
        return Promise.resolve({});
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostService,
        { provide: getRepositoryToken(PostEntity), useValue: {} },
        { provide: getRepositoryToken(OrderEntity), useValue: {} },
        { provide: getRepositoryToken(UserEntity), useValue: {} },
        { provide: getRepositoryToken(CourierRegionEntity), useValue: {} },
        { provide: getRepositoryToken(RegionEntity), useValue: {} },
        { provide: DataSource, useValue: dataSource },
        { provide: ActivityLogService, useValue: { log: jest.fn() } },
        {
          provide: LdgShipmentService,
          useValue: { createShipmentForOrder: jest.fn() },
        },
        { provide: ElchiShipmentService, useValue: elchi },
        { provide: BotService, useValue: { sendMessageToGroup: jest.fn() } },
        {
          provide: MarketplaceSyncService,
          useValue: { recordStatusEvent: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(PostService);
  });

  const elchiCourier = {
    id: 'elchi-courier',
    name: 'Elchi',
    external_provider: 'elchi',
    is_super_courier: false,
  };

  it('darvoza -> yozuvlar -> qatorlar -> commit -> jo`natish (tartib)', async () => {
    const { qr, manager } = makeQueryRunner(elchiCourier);
    dataSource.createQueryRunner.mockReturnValue(qr);

    await service.sendPost('post-new', {
      orderIds: ['o-1', 'o-2'],
      courierId: 'elchi-courier',
    } as any);
    // Fon tsikli — mikrotask navbatini bo'shatamiz.
    await new Promise((r) => setImmediate(r));

    expect(elchi.assertPostDispatchable).toHaveBeenCalledWith(
      'elchi-courier',
      expect.arrayContaining([expect.objectContaining({ id: 'o-1' })]),
    );
    // Qatorlar AYNI tranzaksiya menejeri bilan va yangi pochta id'si bilan.
    expect(elchi.prepareShipmentRows).toHaveBeenCalledWith(
      manager,
      ['o-1', 'o-2'],
      'post-sent',
    );
    expect(calls).toEqual([
      'gate',
      'save-order:o-1',
      'save-order:o-2',
      'prepare-rows',
      'commit',
      'dispatch',
      'dispatch',
    ]);
  });

  it("darvoza o'tmasa (buzuq telefon) -> pochta JO'NATILMAYDI, rollback", async () => {
    const { qr, manager } = makeQueryRunner(elchiCourier);
    dataSource.createQueryRunner.mockReturnValue(qr);
    elchi.assertPostDispatchable.mockRejectedValueOnce(
      new BadRequestException(
        "Elchi'ga jo'natish bloklandi — #2 (mijoz telefoni noto'g'ri (90-123))",
      ),
    );

    await expect(
      service.sendPost('post-new', {
        orderIds: ['o-1', 'o-2'],
        courierId: 'elchi-courier',
      } as any),
    ).rejects.toThrow(/90-123/);

    expect(calls).toEqual(['rollback']);
    // Hech bir buyurtma «Yo'lda» bo'lmadi, qator ham, jo'natish ham yo'q.
    expect(
      manager.save.mock.calls.some(
        ([e]: any[]) => e?.status === Order_status.ON_THE_ROAD,
      ),
    ).toBe(false);
    expect(elchi.prepareShipmentRows).not.toHaveBeenCalled();
    expect(elchi.createShipmentForOrder).not.toHaveBeenCalled();
  });

  it('oddiy kuryer -> Elchi darvozasi va qatorlari ishlamaydi', async () => {
    const { qr } = makeQueryRunner({
      id: 'c-1',
      name: 'Oddiy',
      external_provider: null,
      is_super_courier: false,
    });
    dataSource.createQueryRunner.mockReturnValue(qr);

    await service.sendPost('post-new', {
      orderIds: ['o-1', 'o-2'],
      courierId: 'c-1',
    } as any);

    expect(elchi.assertPostDispatchable).not.toHaveBeenCalled();
    expect(elchi.prepareShipmentRows).not.toHaveBeenCalled();
    expect(elchi.createShipmentForOrder).not.toHaveBeenCalled();
  });
});
