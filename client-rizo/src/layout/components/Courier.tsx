import { memo } from 'react';
import { House, ShoppingBag, MailOpen, CreditCard, Zap, MapPinned, Receipt } from '../../shared/ui/icons';
import SidebarNav from './SidebarNav';
import { bottomSlots, type RoleNavProps } from "./navSlots";
import { useTranslation } from 'react-i18next';
import { useExtraCost } from '../../shared/api/hooks/useExtraCost';

const CourierSidebar = ({ variant }: RoleNavProps) => {
  const { t } = useTranslation(["sidebar", "header"]);

  // Ikki xil ish bitta raqamda: isbot biriktirish KERAK bo'lganlar +
  // ko'rilmagan qarorlar. Ikkisi ham aynan shu sahifada hal bo'ladi.
  const { getCourierCounts } = useExtraCost();
  const { data: extraCostCounts } = getCourierCounts();
  const extraCostBadge =
    Number(extraCostCounts?.awaiting_proof ?? 0) +
    Number(extraCostCounts?.unseen ?? 0);

  const links = [
    { to: '/', icon: <House />, label: t('dashboard'), end: true },
    {
      to: '/courier-orders/orders',
      icon: <ShoppingBag />,
      label: t('orders'),
    },
    { to: '/courier-bulk', icon: <Zap />, label: t('courier_bulk') },
    { to: '/courier-mails', icon: <MailOpen />, label: t('mails') },
    { to: '/cash-box', icon: <CreditCard />, label: t('payments') },
    {
      to: '/my-extra-cost',
      icon: <Receipt />,
      label: t("extra_cost"),
      badge: extraCostBadge,
    },
    { to: '/my-region', icon: <MapPinned />, label: t('myRegion') },
  ];

  return <SidebarNav links={links} variant={variant} bottom={bottomSlots("courier", t)} />;
};

export default memo(CourierSidebar);
