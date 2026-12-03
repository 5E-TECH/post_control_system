import { Post_status, Roles } from 'src/common/enums';
import { JwtPayload } from 'src/common/utils/types/user.type';
import { PostService } from './post.service';

/**
 * KURYER FAQAT O'Z POCHTASINING BUYURTMALARINI KO'RADI.
 *
 * ⚠️ 2026-12-03 audit (orders-1): `GET /post/orders/:id` kuryer uchun
 * egalikni tekshirmasdi — istalgan pochta id'si bilan undagi barcha
 * buyurtmalar (mijoz ismi, telefoni, manzili) ochilardi. Qo'shni
 * `getRejectedPostsOrders` da bu tekshiruv allaqachon bor edi.
 */

const OWN_COURIER = { id: 'c-own', role: Roles.COURIER } as JwtPayload;
const OTHER_COURIER = { id: 'c-other', role: Roles.COURIER } as JwtPayload;
const ADMIN = { id: 'a-1', role: Roles.ADMIN } as JwtPayload;

function makeSvc() {
  const post = {
    id: 'p-1',
    status: Post_status.SENT,
    courier_id: 'c-own',
    order_quantity: 1,
    qr_code_token: 't',
  };
  const postRepo = { findOne: jest.fn().mockResolvedValue(post) };
  const orderRepo = {
    find: jest
      .fn()
      .mockResolvedValue([
        {
          id: 'o-1',
          status: 'on the road',
          total_price: 1000,
          where_deliver: 'address',
        },
      ]),
  };
  const svc = Object.create(PostService.prototype) as PostService;
  Object.assign(svc as unknown as Record<string, unknown>, {
    postRepo,
    orderRepo,
  });
  return { svc, orderRepo };
}

describe('getPostsOrders() — kuryer egaligi', () => {
  it("begona kuryer pochta buyurtmalarini ko'ra olmaydi", async () => {
    const { svc, orderRepo } = makeSvc();
    await expect(
      svc.getPostsOrders('p-1', OTHER_COURIER),
    ).rejects.toMatchObject({ status: 403 });
    expect(orderRepo.find).not.toHaveBeenCalled();
  });

  it("pochta egasi bo'lgan kuryer ko'radi", async () => {
    const { svc } = makeSvc();
    await expect(svc.getPostsOrders('p-1', OWN_COURIER)).resolves.toMatchObject(
      { statusCode: 200 },
    );
  });

  it('admin cheklanmaydi', async () => {
    const { svc } = makeSvc();
    await expect(svc.getPostsOrders('p-1', ADMIN)).resolves.toMatchObject({
      statusCode: 200,
    });
  });
});
