import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { useSignOut } from "../../pages/profile/service/LogOut";
import { LogOut } from "../../shared/ui/icons";
import { Button } from "../../shared/ui/bp";
import { useShell } from "./shellState";

/**
 * «Tizimdan chiqasizmi?» — chiqishdan oldin tasdiq (dizayn tizimi →
 * Navigatsiya → Header). Fokus «Bekor qilish» da: tasodifan Enter bosilsa
 * foydalanuvchi tizimdan chiqib ketmaydi.
 */
const LogoutConfirm = () => {
  const { t } = useTranslation(["header"]);
  const { logoutOpen, closeLogout } = useShell();
  const { mutate: signOut, isPending } = useSignOut();

  return (
    <Modal
      open={logoutOpen}
      onCancel={closeLogout}
      footer={null}
      closable={false}
      centered
      width={400}
      destroyOnHidden
      aria-labelledby="logout-confirm-title"
    >
      <div className="flex flex-col items-center gap-3 px-2 pt-2 text-center">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-bp-bad-soft text-bp-bad"
        >
          <LogOut size={26} />
        </span>
        <h3
          id="logout-confirm-title"
          className="m-0 text-lg font-bold tracking-[-0.01em] text-bp-text"
        >
          {t("logout_confirm.title")}
        </h3>
        <p className="m-0 text-sm text-bp-muted">{t("logout_confirm.text")}</p>
        <div className="mt-2 grid w-full grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={closeLogout} autoFocus>
            {t("logout_confirm.cancel")}
          </Button>
          <Button
            variant="danger-solid"
            onClick={() => signOut()}
            disabled={isPending}
            aria-busy={isPending || undefined}
          >
            <LogOut />
            {t("logout_confirm.ok")}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default LogoutConfirm;
