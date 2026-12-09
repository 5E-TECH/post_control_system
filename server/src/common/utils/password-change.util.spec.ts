import config from 'src/config';
import {
  isPasswordChangePending,
  mustChangePasswordFields,
} from './password-change.util';

describe('password-change.util (`FEATURE_FORCE_PASSWORD_CHANGE`)', () => {
  const original = config.FEATURE_FORCE_PASSWORD_CHANGE;
  afterEach(() => {
    config.FEATURE_FORCE_PASSWORD_CHANGE = original;
  });

  describe('flag yoqiq', () => {
    beforeEach(() => {
      config.FEATURE_FORCE_PASSWORD_CHANGE = true;
    });

    it("boshqa odam qo'ygan parol — talab yoqiladi", () => {
      expect(mustChangePasswordFields('admin', 'user')).toEqual({
        must_change_password: true,
      });
      // Yangi foydalanuvchi (hali id yo'q).
      expect(mustChangePasswordFields('admin')).toEqual({
        must_change_password: true,
      });
    });

    it("bot vaqtinchalik paroli (amalchi yo'q) — talab yoqiladi", () => {
      expect(mustChangePasswordFields(undefined)).toEqual({
        must_change_password: true,
      });
    });

    it("o'z parolini o'zi qo'ysa — talab yo'q", () => {
      expect(mustChangePasswordFields('u-1', 'u-1')).toEqual({
        must_change_password: false,
      });
    });

    it('faqat parol sessiyasi cheklanadi, Telegram sessiyasi emas', () => {
      expect(isPasswordChangePending(true, {})).toBe(true);
      expect(isPasswordChangePending(true, undefined)).toBe(true);
      expect(isPasswordChangePending(true, { via: 'telegram' })).toBe(false);
      expect(isPasswordChangePending(false, {})).toBe(false);
      expect(isPasswordChangePending(null, {})).toBe(false);
    });
  });

  describe("flag o'chiq (Beepost)", () => {
    beforeEach(() => {
      config.FEATURE_FORCE_PASSWORD_CHANGE = false;
    });

    it('ustunga umuman tegilmaydi', () => {
      expect(mustChangePasswordFields('admin', 'user')).toEqual({});
      expect(mustChangePasswordFields(undefined)).toEqual({});
    });

    it('hech kim cheklanmaydi', () => {
      expect(isPasswordChangePending(true, {})).toBe(false);
    });
  });
});
