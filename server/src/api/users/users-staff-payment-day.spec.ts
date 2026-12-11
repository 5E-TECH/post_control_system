import { Roles, Status } from 'src/common/enums';
import { UserEntity } from 'src/core/entity/users.entity';
import { UserSalaryEntity } from 'src/core/entity/user-salary.entity';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { UserService } from './users.service';

/**
 * XODIM YARATISH — «ISHGA KIRGAN SANASI»SIZ (2026-12-11).
 *
 * Avval to'lov kuni `toLocaleDateString('uz-UZ').split('.')[0]` bilan
 * olinardi. Node (to'liq ICU) uz-UZ sanani "11/12/2026" ko'rinishida beradi —
 * nuqta yo'q, natija NaN, `user_salary` INSERT esa «invalid input syntax for
 * type integer» bilan yiqilardi. Ekranda: «Ichki xatolik», xodim yaratilmaydi.
 * Rizo serverida ham aynan shunday edi.
 */

const SUPERADMIN: JwtPayload = {
  id: 'super-1',
  role: Roles.SUPERADMIN,
  status: Status.ACTIVE,
};

function makeService() {
  const salaries: Record<string, unknown>[] = [];
  let seq = 0;
  const manager = {
    findOne: jest.fn(() => Promise.resolve(null)),
    create: jest.fn((_E: unknown, e: Record<string, unknown>) => ({ ...e })),
    save: jest.fn((e: Record<string, unknown>) => {
      if (!e.id) e.id = `row-${++seq}`;
      return Promise.resolve(e);
    }),
  };
  const svc = Object.create(UserService.prototype) as UserService;
  Object.assign(svc as any, {
    dataSource: {
      createQueryRunner: () => ({
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        manager,
      }),
    },
    bcrypt: { encrypt: jest.fn((p: string) => Promise.resolve(`hash:${p}`)) },
    activityLog: { log: jest.fn() },
  });
  manager.create.mockImplementation(
    (E: unknown, e: Record<string, unknown>) => {
      const row = { ...e };
      if (E === UserSalaryEntity) salaries.push(row);
      return row;
    },
  );
  type Creator = (dto: object, actor: JwtPayload) => Promise<unknown>;
  const creator = (method: string) =>
    (svc as unknown as Record<string, Creator>)[method].bind(svc) as Creator;
  return { creator, salaries, manager };
}

describe("Xodim yaratish — to'lov kuni berilmasa", () => {
  it.each(['createRegistrator', 'createLogist', 'createAdmin'])(
    '%s — bugungi kun olinadi (NaN emas)',
    async (method) => {
      const { creator, salaries, manager } = makeService();

      await creator(method)(
        {
          name: 'Xodim',
          phone_number: '+998900000021',
          password: 'p123456',
          salary: 1_000_000,
        },
        SUPERADMIN,
      );

      expect(salaries).toHaveLength(1);
      const day = salaries[0].payment_day;
      expect(Number.isInteger(day)).toBe(true);
      expect(day).toBe(new Date().getDate());
      // Xodim qatori ham saqlandi.
      expect(manager.create).toHaveBeenCalledWith(
        UserEntity,
        expect.objectContaining({ phone_number: '+998900000021' }),
      );
    },
  );

  it.each(['createRegistrator', 'createLogist'])(
    "%s — berilgan to'lov kuni o'zgarmaydi",
    async (method) => {
      const { creator, salaries } = makeService();

      await creator(method)(
        {
          name: 'Xodim',
          phone_number: '+998900000022',
          password: 'p123456',
          salary: 1_000_000,
          payment_day: 25,
        },
        SUPERADMIN,
      );

      expect(salaries[0].payment_day).toBe(25);
    },
  );
});
