import {
  WebSocketGateway,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';

import { Server } from 'socket.io';

/**
 * Jonli xabarlar kanali.
 *
 * ⚠️ 2026-12-03 audit (security-12): avval bu yerda `order_sold` hodisasi
 * bor edi — istalgan anonim mijoz ulanib, istalgan ma'lumotni yuborsa, server
 * uni HAMMA ulanganlarga `order_update` sifatida tarqatardi (soxta xabar va
 * trafik ko'paytirish kanali). Sayt bu kanalga obuna emas (`socket.io-client`
 * o'rnatilmagan) va server kodi bu hodisani hech qayerda chaqirmaydi, shuning
 * uchun mijozdan qabul qilish butunlay olib tashlandi. Kelajakda jonli
 * xabarlar kerak bo'lsa, ular faqat SERVERDAN (`this.server.emit`) va
 * tokenni tekshirgan ulanishlarga yuborilishi kerak.
 */
@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class OrderGateaway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private server: Server;

  afterInit(server: Server) {
    this.server = server;
  }

  handleConnection() {}

  handleDisconnect() {}
}
