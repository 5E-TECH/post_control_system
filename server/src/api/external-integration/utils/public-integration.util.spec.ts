import { ExternalIntegrationController } from '../external-integration.controller';
import {
  publicIntegrationResponse,
  toPublicIntegration,
} from './public-integration.util';

/**
 * ⚠️ 2026-12-03 audit (security-4): integratsiya javoblari hamkorning
 * `api_key`, `api_secret`, `password` ini ochiq qaytarardi —
 * `GET /external-integration/active` ni REGISTRATOR ham ko'radi.
 */

const SECRET = 'sk-live-very-secret';
const integration = () => ({
  id: 'i-1',
  name: 'Adosh',
  slug: 'adosh',
  username: 'beepost',
  api_key: SECRET,
  api_secret: SECRET,
  password: SECRET,
  market: { id: 'm-1', name: 'Market' },
});

describe('toPublicIntegration', () => {
  it("maxfiy qiymatlar o'rniga faqat «kiritilgan» belgisini qaytaradi", () => {
    const res = toPublicIntegration(integration());
    expect(JSON.stringify(res)).not.toContain(SECRET);
    expect(res).toMatchObject({
      id: 'i-1',
      username: 'beepost',
      api_key_set: true,
      api_secret_set: true,
      password_set: true,
    });
  });

  it("bo'sh maydonlar «kiritilmagan» bo'ladi", () => {
    const res = toPublicIntegration({ id: 'i-2', api_key: null, password: '' });
    expect(res).toMatchObject({
      api_key_set: false,
      api_secret_set: false,
      password_set: false,
    });
  });
});

describe('ExternalIntegrationController — har bir javob tozalanadi', () => {
  const ok = (data: unknown) =>
    Promise.resolve({ statusCode: 200, message: 'success', data });
  const service = {
    findAll: jest.fn(() => ok([integration(), integration()])),
    findActive: jest.fn(() => ok([integration()])),
    findOne: jest.fn(() => ok(integration())),
    findBySlug: jest.fn(() => ok(integration())),
    create: jest.fn(() => ok(integration())),
    update: jest.fn(() => ok(integration())),
  };
  const ctrl = new ExternalIntegrationController(service as never);

  it.each([
    ['findAll', () => ctrl.findAll()],
    ['findActive (registrator)', () => ctrl.findActive()],
    ['findOne', () => ctrl.findOne('i-1')],
    ['findBySlug', () => ctrl.findBySlug('adosh')],
    ['create', () => ctrl.create({} as never, {} as never)],
    ['update', () => ctrl.update('i-1', {} as never, {} as never)],
  ])('%s maxfiy qiymat qaytarmaydi', async (_name, call) => {
    const res = await call();
    expect(JSON.stringify(res)).not.toContain(SECRET);
    expect(res).toMatchObject({ statusCode: 200 });
  });
});

describe('publicIntegrationResponse', () => {
  it("data yo'q javobni o'zgartirmaydi", () => {
    const res = { statusCode: 200, message: 'x' };
    expect(publicIntegrationResponse(res)).toBe(res);
  });
});
