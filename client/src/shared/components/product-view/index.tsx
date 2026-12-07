import { Pagination, type PaginationProps } from "antd";
import { Trash2, Package, Store, Loader2, Edit, X, Upload, ImageIcon, Save } from "../../ui/icons";
import { Button, TABLE, TONE_SOFT, cx } from "../../ui/bp";
import { memo, type FC, useRef } from "react";
import { useProduct } from "../../api/hooks/useProduct";
import ConfirmPopup from "../confirmPopup";
import { useApiNotification } from "../../hooks/useApiNotification";
import { useParamsHook } from "../../hooks/useParams";
import { useDispatch, useSelector } from "react-redux";
import { setLimit, setPage } from "../../lib/features/paginationProductSlice";
import { useTranslation } from "react-i18next";
import type { RootState } from "../../../app/store";
import { DEFAULT_PRODUCT_IMAGE } from "../../const";
import { useState } from "react";

interface IProps {
  data: any;
  total?: number;
}

/**
 * index.css dagi `@media (max-width: 900px)` qoidasi jadvalni kartaga
 * aylantiradi; planshetda (768–900) jadval o'z ko'rinishida qolsin.
 */
const MD_ROW = "max-xl:border-b-0!";
const MD_TH = "max-xl:table-cell!";
const MD_TD = "max-xl:table-cell! max-xl:border-b-0! max-xl:px-4! max-xl:py-2!";

/** Jadvaldagi amal tugmasi (32 px, chegarali). */
const ACT_BTN =
  "bp-focus flex size-8 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card transition-colors disabled:cursor-not-allowed disabled:border-bp-border disabled:bg-bp-dis-bg disabled:text-bp-dis-fg [&_svg]:size-[15px]";
/** Telefon kartasidagi amal tugmasi (44 px, fonsiz). */
const ACT_BTN_M =
  "bp-focus flex size-11 cursor-pointer items-center justify-center rounded-bp-ctl transition-colors disabled:cursor-not-allowed disabled:text-bp-dis-fg [&_svg]:size-[18px]";
const EDIT_TONE = "text-bp-info hover:bg-bp-info-soft";
const DEL_TONE = "text-bp-danger hover:bg-bp-bad-soft";

/** Okean sahifalash: «Jami: N ta» sahifalar bilan birga markazda. */
const PAGINATION_CLS =
  "cursor-pointer tabular-nums max-md:flex-wrap max-md:justify-center max-md:gap-y-2.5 [&_.ant-pagination-item]:rounded-bp-seg! [&_.ant-pagination-item]:border-bp-line! [&_.ant-pagination-item]:font-semibold [&_.ant-pagination-item-link]:rounded-bp-seg! [&_.ant-pagination-item-link]:border-bp-line! [&_.ant-pagination-item.ant-pagination-item-active]:border-transparent! [&_.ant-pagination-item-active]:bp-primary! [&_.ant-pagination-item-active_a]:text-white! max-sm:[&_.ant-pagination-options]:block! max-md:[&_.ant-pagination-options]:ms-0! max-md:[&_.ant-pagination-options]:basis-full max-md:[&_.ant-pagination-options]:text-center";

/** Oyna maydoni: 44 px, telefonda 48 px / 16 px. */
const LABEL = "mb-1.5 block text-[13px] font-semibold text-bp-text";
const BTN_PHONE = "max-md:h-12 max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]";

const ProductView: FC<IProps> = ({ data, total }) => {
  const { t } = useTranslation("product");
  const dispatch = useDispatch();
  const [popup, setPopup] = useState(false);
  const [deleteItem, setDeleteItem] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Edit modal state
  const [editModal, setEditModal] = useState(false);
  const [editItem, setEditItem] = useState<{
    id: string;
    name: string;
    image_url: string;
  } | null>(null);
  const [editName, setEditName] = useState("");
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string>("");
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const { getParam, setParam, removeParam } = useParamsHook();
  const page = Number(getParam("page") || 1);
  const limit = Number(getParam("limit") || 10);

  const onChange: PaginationProps["onChange"] = (newPage, newLimit) => {
    if (newPage === 1) {
      dispatch(setPage(newPage));
      removeParam("page");
    } else {
      dispatch(setPage(newPage));
      setParam("page", newPage);
    }

    if (newLimit === 10) {
      dispatch(setLimit(newLimit));
      removeParam("limit");
    } else {
      dispatch(setLimit(newLimit));
      setParam("limit", newLimit);
    }
  };

  const user = useSelector((state: RootState) => state.roleSlice);
  const canDelete = user.role !== "operator";

  const { deleteProduct, updateProduct } = useProduct();
  const { handleSuccess, handleApiError } = useApiNotification();

  const handleDelete = () => {
    deleteProduct.mutate(deleteItem?.id, {
      onSuccess: () => {
        handleSuccess("Mahsulot muvaffaqiyatli o'chirib tashlandi");
      },
      onError: (err: any) =>
        handleApiError(err, "mahsulotini o'chirishda xatolik yuz berdi"),
    });
    setPopup(false);
  };

  const handlePopup = (id: any, name: string) => {
    setPopup(true);
    setDeleteItem({ id, name });
  };

  // Edit handlers
  const handleEditPopup = (item: any) => {
    setEditItem({
      id: item.id,
      name: item.name,
      image_url: item.image_url || "",
    });
    setEditName(item.name);
    setEditImagePreview(item.image_url || "");
    setEditImage(null);
    setEditModal(true);
  };

  const handleEditImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleEditSubmit = () => {
    if (!editItem || !editName.trim()) return;

    const formData = new FormData();
    formData.append("name", editName.trim());
    if (editImage) {
      formData.append("image", editImage);
    }

    updateProduct.mutate(
      {
        id: editItem.id,
        data: formData,
        isMarket: user.role === "market" || user.role === "operator",
      },
      {
        onSuccess: () => {
          handleSuccess("Mahsulot muvaffaqiyatli yangilandi");
          setEditModal(false);
          setEditItem(null);
          setEditName("");
          setEditImage(null);
          setEditImagePreview("");
        },
        onError: (err: any) =>
          handleApiError(err, "Mahsulotni yangilashda xatolik yuz berdi"),
      }
    );
  };

  const closeEditModal = () => {
    setEditModal(false);
    setEditItem(null);
    setEditName("");
    setEditImage(null);
    setEditImagePreview("");
  };

  // Data massiv ekanligini tekshirish
  const products = Array.isArray(data) ? data : [];

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 px-6 py-14 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
          <Package className="size-7" />
        </span>
        <h3 className="m-0 text-base font-bold text-bp-text">
          Mahsulotlar topilmadi
        </h3>
        <p className="m-0 max-w-md text-sm text-bp-muted">
          Hozircha hech qanday mahsulot yo'q
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Desktop Table (planshetda ham jadval) */}
      <div className={cx("hidden md:block", TABLE.wrap)}>
        <table className={TABLE.table}>
          <thead>
            <tr className={cx(TABLE.headRow, MD_ROW)}>
              <th className={cx(TABLE.th, "w-14", MD_TH)}>
                #
              </th>
              <th className={cx(TABLE.th, MD_TH)}>
                {t("productName")}
              </th>
              {user.role !== "market" && user.role !== "operator" && (
                <th className={cx(TABLE.th, MD_TH)}>
                  {t("popup.market")}
                </th>
              )}
              <th className={cx(TABLE.th, "w-28 text-center", MD_TH)}>
                {t("action")}
              </th>
            </tr>
          </thead>
          <tbody className="text-bp-text">
            {products.map((item: any, inx: number) => (
              <tr
                key={item?.id}
                className={cx(TABLE.row, MD_ROW)}
              >
                <td className={cx(TABLE.td, "whitespace-nowrap", MD_TD)}>
                  <span className="text-sm text-bp-faint tabular-nums">
                    {(page - 1) * limit + inx + 1}
                  </span>
                </td>
                <td className={cx(TABLE.td, MD_TD)}>
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-bp-in bg-bp-sub">
                      <img
                        src={item?.image_url || DEFAULT_PRODUCT_IMAGE}
                        alt={item?.name}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            DEFAULT_PRODUCT_IMAGE;
                        }}
                      />
                    </div>
                    <span className="max-w-[340px] truncate text-sm font-semibold text-bp-text">
                      {item?.name}
                    </span>
                  </div>
                </td>
                {user.role !== "market" && user.role !== "operator" && (
                  <td className={cx(TABLE.td, MD_TD)}>
                    <div className="flex items-center gap-2">
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-bp-seg bg-bp-brand-soft text-bp-brand-ink">
                        <Store className="size-3.5" />
                      </div>
                      <span className="max-w-[180px] truncate text-sm text-bp-muted">
                        {item?.user?.name || "-"}
                      </span>
                    </div>
                  </td>
                )}
                <td className={cx(TABLE.td, "text-center whitespace-nowrap", MD_TD)}>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      onClick={() => handleEditPopup(item)}
                      disabled={updateProduct.isPending}
                      className={cx(ACT_BTN, EDIT_TONE)}
                    >
                      <Edit />
                    </button>
                    {canDelete && (
                    <button
                      onClick={() => handlePopup(item.id, item.name)}
                      disabled={deleteProduct.isPending}
                      className={cx(ACT_BTN, DEL_TONE, "hover:border-bp-danger-line")}
                    >
                      {deleteProduct.isPending &&
                      deleteItem?.id === item.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Trash2 />
                      )}
                    </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-bp-border md:hidden">
        {products.map((item: any) => (
          <div
            key={item?.id}
            className="py-2.5 pl-3.5 pr-1.5 transition-colors hover:bg-bp-row-hover"
          >
            <div className="flex items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-bp-in bg-bp-sub">
                <img
                  src={item?.image_url || DEFAULT_PRODUCT_IMAGE}
                  alt={item?.name}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                  }}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <p className="m-0 line-clamp-2 break-words text-sm font-semibold leading-snug text-bp-text">
                  {item?.name}
                </p>
                {user.role !== "market" && item?.user?.name && (
                  <p className="m-0 flex items-center gap-1 text-xs text-bp-muted">
                    <Store className="size-[13px] shrink-0" />
                    <span className="truncate">{item?.user?.name}</span>
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center">
                <button
                  onClick={() => handleEditPopup(item)}
                  disabled={updateProduct.isPending}
                  className={cx(ACT_BTN_M, EDIT_TONE)}
                >
                  <Edit />
                </button>
                {canDelete && (
                <button
                  onClick={() => handlePopup(item.id, item.name)}
                  disabled={deleteProduct.isPending}
                  className={cx(ACT_BTN_M, DEL_TONE)}
                >
                  {deleteProduct.isPending && deleteItem?.id === item.id ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Trash2 />
                  )}
                </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      {total && total > 0 && (
        <div className="flex flex-col items-center gap-2.5 border-t border-bp-border px-3 py-3.5 sm:flex-row sm:justify-center md:px-5">
          <span className="text-sm text-bp-muted tabular-nums sm:hidden">
            Jami: <b className="text-bp-text">{total}</b> ta
          </span>
          <Pagination
            showSizeChanger
            current={page}
            total={total}
            pageSize={limit}
            onChange={onChange}
            size="small"
            responsive
            className={PAGINATION_CLS}
            showTotal={(total) => (
              <span className="hidden text-sm text-bp-muted tabular-nums sm:inline">
                Jami: <b className="text-bp-text">{total}</b> ta
              </span>
            )}
          />
        </div>
      )}

      {/* Delete Confirmation Popup */}
      <ConfirmPopup
        isShow={popup}
        title={`"${deleteItem?.name}" mahsulotini o'chirishni tasdiqlaysizmi?`}
        description="Bu amalni ortga qaytarib bo'lmaydi."
        confirmText="Ha, o'chir"
        cancelText="Bekor qilish"
        onConfirm={handleDelete}
        onCancel={() => setPopup(false)}
      />

      {/* Edit Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-bp-scrim"
            onClick={closeEditModal}
          />

          {/* Modal — telefonda pastki varaqa */}
          <div className="relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-bp-border bg-bp-card text-bp-text shadow-bp-pop md:max-h-[calc(100vh-48px)] md:w-[480px] md:max-w-full md:rounded-2xl">
            <span
              aria-hidden="true"
              className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden"
            />
            {/* Header */}
            <div className="z-10 flex shrink-0 items-center justify-between gap-3 bg-bp-card px-4 pb-3 pt-2 md:border-b md:border-bp-border md:pb-4 md:pl-6 md:pr-5 md:pt-5">
              <h3 className="m-0 flex min-w-0 items-center gap-3 text-[17px] font-bold tracking-[-0.01em] text-bp-text md:text-lg">
                <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-[10px] md:size-10", TONE_SOFT.blue)}>
                  <Edit className="size-[18px] md:size-5" />
                </span>
                Mahsulotni tahrirlash
              </h3>
              <button
                onClick={closeEditModal}
                className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip md:size-9 md:border-transparent md:bg-transparent md:text-bp-muted md:hover:border-transparent md:hover:bg-bp-sub md:hover:text-bp-text"
              >
                <X className="size-[18px]" />
              </button>
            </div>

            {/* Body */}
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-1 md:px-6 md:py-5">
              {/* Image Upload */}
              <div>
                <label className={LABEL}>
                  Rasm
                </label>
                <div
                  onClick={() => editFileInputRef.current?.click()}
                  className="group relative h-[168px] w-full cursor-pointer overflow-hidden rounded-bp-in border-2 border-dashed border-bp-border bg-bp-strip transition-colors hover:border-bp-line-hover"
                >
                  {editImagePreview ? (
                    <>
                      <img
                        src={editImagePreview}
                        alt="Preview"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 flex h-11 items-center justify-center bg-gradient-to-b from-black/0 to-black/70 transition-colors group-hover:to-black/80">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                          <Upload className="size-[18px]" />
                          Rasmni o'zgartirish
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-bp-faint">
                      <ImageIcon className="size-10" />
                      <span className="text-[13px] font-medium">Rasm yuklash</span>
                    </div>
                  )}
                </div>
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEditImageChange}
                  className="hidden"
                />
              </div>

              {/* Name Input */}
              <div>
                <label className={LABEL}>
                  Mahsulot nomi
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Mahsulot nomini kiriting"
                  className="h-11 w-full rounded-bp-ctl border border-bp-line bg-bp-card px-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-12 max-md:text-base"
                />
              </div>
            </div>

            {/* Footer — telefonda «Saqlash» tepada, to'liq kenglikda */}
            <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-bp-border px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 md:flex-row md:items-center md:justify-end md:bg-bp-strip md:px-6 md:py-4">
              <Button
                variant="secondary"
                onClick={closeEditModal}
                className={BTN_PHONE}
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                onClick={handleEditSubmit}
                disabled={updateProduct.isPending || !editName.trim()}
                className={BTN_PHONE}
              >
                {updateProduct.isPending ? (
                  <>
                    <Loader2 className="animate-spin" />
                    <span className="hidden sm:inline">Saqlanmoqda...</span>
                    <span className="sm:hidden">...</span>
                  </>
                ) : (
                  <>
                    <Save />
                    Saqlash
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default memo(ProductView);
