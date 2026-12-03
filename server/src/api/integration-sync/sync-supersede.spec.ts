import { IntegrationSyncService } from './integration-sync.service';

/**
 * HAMKOR SAYTIGA ESKIRGAN HOLAT YUBORILMAYDI.
 *
 * ⚠️ 2026-12-03 audit (integrations-9): bir buyurtmaning sync joblari bir-
 * biridan mustaqil edi. "Sotildi" jobi xato tufayli qayta urinishga qolsa,
 * shu orada buyurtma qaytarilsa — "qaytarildi" oldin yetib borar, keyin eski
 * "sotildi" qayta urinishda yozilib, hamkorda noto'g'ri holat qolardi.
 * "Qayta yuborish" tugmalari ham eski joblarni ko'r-ko'rona qaytarardi.
 */

function makeQb(result: { affected?: number; count?: number } = {}) {
  const calls: Array<[string, ...unknown[]]> = [];
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['update', 'set', 'where', 'andWhere']) {
    qb[m] = jest.fn((...args: unknown[]) => {
      calls.push([m, ...args]);
      return qb;
    });
  }
  qb.execute = jest.fn().mockResolvedValue({ affected: result.affected ?? 0 });
  qb.getCount = jest.fn().mockResolvedValue(result.count ?? 0);
  return { qb, calls };
}

function makeSvc(qbResult: { affected?: number; count?: number } = {}) {
  const { qb, calls } = makeQb(qbResult);
  const syncQueueRepo = {
    createQueryBuilder: jest.fn(() => qb),
    create: jest.fn((x: unknown) => x),
    save: jest.fn(async (x: unknown) => x),
  };
  const svc = Object.create(
    IntegrationSyncService.prototype,
  ) as IntegrationSyncService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    syncQueueRepo,
    orderRepo: {
      findOne: jest.fn().mockResolvedValue({
        id: 'o-1',
        external_id: 'EXT-1',
        operator: 'external_adosh',
      }),
    },
    integrationRepo: {
      findOne: jest.fn().mockResolvedValue({
        id: 'int-1',
        name: 'Adosh',
        status_sync_config: { enabled: true },
        status_mapping: { rollback: 'returned' },
      }),
    },
    logger: {
      log: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    },
    triggerWorker: jest.fn(),
    activityLog: { log: jest.fn() },
    externalIntegrationService: { getValidToken: jest.fn() },
  });
  return { svc, syncQueueRepo, calls };
}

describe('queueStatusSync — eski joblar eskiradi', () => {
  it("yangi holat navbatga qo'yilganda eski pending/failed joblar superseded bo'ladi", async () => {
    const { svc, syncQueueRepo, calls } = makeSvc({ affected: 1 });
    await svc.queueStatusSync('o-1', 'rollback', 'sold', 'waiting');

    const set = calls.find((c) => c[0] === 'set')?.[1] as Record<
      string,
      unknown
    >;
    expect(set.status).toBe('superseded');
    expect(calls).toContainEqual([
      'where',
      'order_id = :orderId',
      { orderId: 'o-1' },
    ]);
    expect(calls).toContainEqual([
      'andWhere',
      'status IN (:...statuses)',
      { statuses: ['pending', 'failed'] },
    ]);
    // Yangi job baribir qo'shiladi.
    expect(syncQueueRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'rollback', status: 'pending' }),
    );
  });
});

describe('processJob — yuborishdan oldin', () => {
  const job = () => ({
    id: 'j-old',
    order_id: 'o-1',
    integration_id: 'int-1',
    created_at: 1000,
    status: 'processing',
    integration: { is_active: true, status_sync_config: {} },
  });

  it("yangiroq job bo'lsa — eski holat YUBORILMAYDI va superseded bo'ladi", async () => {
    const { svc, syncQueueRepo } = makeSvc({ count: 1 });
    const j = job();
    await (
      svc as unknown as { processJob: (j: unknown) => Promise<void> }
    ).processJob(j);
    expect(syncQueueRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'j-old', status: 'superseded' }),
    );
    const ext = (
      svc as unknown as {
        externalIntegrationService: { getValidToken: jest.Mock };
      }
    ).externalIntegrationService;
    expect(ext.getValidToken).not.toHaveBeenCalled();
  });
});

describe("qo'lda qayta yuborish", () => {
  it('bulkRetrySyncJobs eskirgan joblarni qaytarmaydi', async () => {
    const { svc, calls } = makeSvc({ affected: 1 });
    const res = (await svc.bulkRetrySyncJobs(['j-1', 'j-2'])) as {
      data: { count: number; skipped_stale: number };
    };
    expect(
      calls.some(
        (c) => c[0] === 'andWhere' && String(c[1]).includes('NOT EXISTS'),
      ),
    ).toBe(true);
    expect(res.data).toEqual({ count: 1, skipped_stale: 1 });
  });

  it('retryAllFailedSyncs eskirgan joblarni qaytarmaydi', async () => {
    const { svc, calls } = makeSvc({ affected: 0 });
    await svc.retryAllFailedSyncs();
    expect(
      calls.some(
        (c) => c[0] === 'andWhere' && String(c[1]).includes('NOT EXISTS'),
      ),
    ).toBe(true);
  });
});
