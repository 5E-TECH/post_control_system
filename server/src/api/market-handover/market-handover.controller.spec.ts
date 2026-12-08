import { ROLES_KEY } from 'src/common/decorator/roles.decorator';
import { Roles } from 'src/common/enums';
import { MarketHandoverController } from './market-handover.controller';

/**
 * «Hammasini bir martada topshirish» — FAQAT superadmin. Admin/registrator
 * ham qo'shib qo'yilsa, yuzlab posilka bitta bosish bilan yopilishi mumkin.
 */
describe('MarketHandoverController — rollar', () => {
  it('admin/handover-all faqat SUPERADMIN uchun', () => {
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      MarketHandoverController.prototype.adminHandoverAll,
    );
    expect(roles).toEqual([Roles.SUPERADMIN]);
  });
});
