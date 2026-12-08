import { memo, useState } from "react";
import { Image } from "antd";
import { useProduct } from "../../../shared/api/hooks/useProduct";
import {
  X,
  Upload,
  ImagePlus,
  Package,
  Loader2,
  AlertCircle,
  RotateCcw,
  Save,
} from "../../../shared/ui/icons";
import { useParams } from "react-router-dom";
import Popup from "../../../shared/ui/Popup";
import { useForm, type Resolver } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { useApiNotification } from "../../../shared/hooks/useApiNotification";
import { useTranslation } from "react-i18next";
import defaultImage from "../../../shared/assets/product/empty.webp";
import { Button, cx } from "../../../shared/ui/bp";

/** Forma maydoni: 40 px (kompyuter 46), telefonda 48 px / 16 px. */
const LABEL = "mb-2 block text-[13px] font-semibold text-bp-text";
const ICON =
  "pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-bp-faint";
const INPUT =
  "h-10 w-full rounded-bp-ctl border bg-bp-card pl-11 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint max-md:h-12 max-md:text-base lg:h-[46px]";
const OK =
  "border-bp-line hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring";
const BAD = "border-bp-danger shadow-bp-ring-bad";
const ERR = "mb-0 mt-1.5 flex items-center gap-1 text-xs font-medium text-bp-danger";

// Yup validation
const schema = yup.object().shape({
  name: yup.string().required("Mahsulot nomi majburiy!"),
  image: yup.mixed<FileList>().notRequired(),
});

interface FormValues {
  name: string;
  image?: FileList;
}

const AddProduct = () => {
  const { t } = useTranslation("product");
  const { createProduct } = useProduct();
  const [showConfirm, setShowConfirm] = useState(false);
  const { id } = useParams();
  const [dragActive, setDragActive] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: yupResolver(schema) as Resolver<FormValues, any>,
  });

  const file = watch("image")?.[0] || null;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setValue("image", e.dataTransfer.files as any);
    }
  };

  const handleDiscard = () => {
    reset();
  };

  const { handleSuccess, handleApiError } = useApiNotification();

  const onSubmit = async (values: FormValues) => {
    const formData = new FormData();
    formData.append("name", values.name);
    formData.append("market_id", id ? id : "");

    if (values.image && values.image.length > 0) {
      formData.append("image", values.image[0]);
    } else {
      const response = await fetch(defaultImage);
      const blob = await response.blob();
      formData.append("image", blob, "default.png");
    }

    try {
      createProduct.mutate(formData, {
        onSuccess: () => {
          handleSuccess("Mahsulot muvaffaqiyatli qo'shildi");
          reset();
        },
        onError: (err: any) =>
          handleApiError(err, "Mahsulot yaratishda xatolik yuz berdi"),
      });
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="overflow-hidden rounded-bp-card border border-bp-border bg-bp-card text-bp-text shadow-bp-card">
      {/* Header */}
      <div className="bp-hero px-4 py-3.5 md:px-[22px] md:py-4">
        <h2 className="m-0 flex items-center gap-2 text-base font-bold tracking-[-0.01em] text-white">
          <Package className="size-[18px] shrink-0" />
          {t("productInformation")}
        </h2>
        <p className="m-0 text-[13px] text-white/80">
          Yangi mahsulot ma'lumotlarini kiriting
        </p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
        <div className="grid grid-cols-1 gap-[18px] p-4 md:gap-6 md:p-[22px] lg:grid-cols-2">
          {/* Left Column - Name Input */}
          <div className="flex flex-col">
            <div>
              <label className={LABEL}>
                {t("productName")} <span className="text-bp-danger">*</span>
              </label>
              <div className="relative">
                <Package className={ICON} />
                <input
                  className={cx(INPUT, errors.name ? BAD : OK)}
                  type="text"
                  placeholder={`${t("productName")}...`}
                  {...register("name")}
                />
              </div>
              {errors.name && (
                <p className={ERR}>
                  <AlertCircle className="size-3.5 shrink-0" />
                  {errors.name.message}
                </p>
              )}
            </div>
          </div>

          {/* Right Column - Image Upload */}
          <div>
            <label className={LABEL}>
              {t("productRasmi")}
            </label>
            <div
              className={`relative flex h-44 w-full items-center justify-center rounded-bp-in border-2 border-dashed transition-colors md:h-[184px] ${
                dragActive
                  ? "border-bp-focus bg-bp-brand-soft"
                  : file
                  ? "border-bp-ok bg-bp-ok-soft"
                  : "border-bp-border bg-bp-strip hover:border-bp-line-hover"
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDrop={handleDrop}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragActive(false);
              }}
            >
              {!file ? (
                <div className="flex flex-col items-center gap-1.5 p-3 text-center">
                  <div className="mb-0.5 flex size-[52px] items-center justify-center rounded-[10px] bg-bp-brand-soft text-bp-brand-ink">
                    <ImagePlus className="size-6" />
                  </div>
                  <p className="m-0 text-[13px] font-semibold text-bp-text">
                    {t("dragAndDrop")}
                  </p>
                  <p className="m-0 text-xs text-bp-muted">
                    {t("or")}
                  </p>
                  <div className="relative inline-block">
                    <button
                      type="button"
                      className="flex h-11 items-center gap-1.5 rounded-bp-ctl bg-bp-brand-soft px-4 text-sm font-semibold text-bp-brand-ink transition-colors hover:bg-bp-brand-press md:h-[34px] md:px-3.5 md:text-[13px]"
                    >
                      <Upload className="size-4 shrink-0 md:size-[15px]" />
                      {t("browseImage")}
                    </button>
                    <input
                      type="file"
                      accept="image/*"
                      {...register("image")}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </div>
                </div>
              ) : (
                <div className="relative h-full w-full p-2 md:p-3">
                  <Image
                    src={URL.createObjectURL(file)}
                    alt="Preview"
                    className="h-full w-full rounded-bp-seg object-contain"
                    style={{ maxHeight: "140px" }}
                  />
                  <button
                    type="button"
                    onClick={() => reset({ image: undefined })}
                    className="bp-focus absolute right-1 top-1 flex size-10 cursor-pointer items-center justify-center rounded-bp-seg bg-bp-danger-fill text-white shadow-bp-card transition-colors hover:bg-bp-danger-hover md:size-8"
                  >
                    <X className="size-4" />
                  </button>
                  <div className="absolute bottom-1 left-1 right-12 rounded-bp-seg bg-black/50 px-2 py-1 md:right-10">
                    <p className="m-0 truncate text-xs text-white">{file.name}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons - Mobile (pastda, to'liq kenglikda: «Saqlash» tepada) */}
        <div className="flex flex-col gap-2.5 border-t border-bp-border px-4 pb-4 pt-3.5 md:hidden">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={createProduct.isPending}
            className="w-full"
          >
            {createProduct.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Save />
            )}
            <span>{createProduct.isPending ? "Saqlanmoqda..." : t("save")}</span>
            <span className="hidden">{createProduct.isPending ? "..." : "Saqlash"}</span>
          </Button>
          <Button
            onClick={() => setShowConfirm(true)}
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
          >
            <RotateCcw />
            <span>{t("discard")}</span>
            <span className="hidden">Tozala</span>
          </Button>
        </div>

        {/* Action Buttons - Desktop */}
        <div className="hidden justify-end gap-2.5 border-t border-bp-border px-[22px] py-4 md:flex">
          <Button
            onClick={() => setShowConfirm(true)}
            type="button"
            variant="secondary"
          >
            <RotateCcw />
            {t("discard")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={createProduct.isPending}
          >
            {createProduct.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Save />
            )}
            {createProduct.isPending ? "Saqlanmoqda..." : t("save")}
          </Button>
        </div>
      </form>

      {/* Confirm Discard Popup */}
      <Popup isShow={showConfirm} onClose={() => setShowConfirm(false)} sheetOnPhone>
        <div className="w-full rounded-t-[24px] border border-bp-border bg-bp-card px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-2 text-center text-bp-text shadow-bp-pop md:w-[400px] md:rounded-bp-card md:p-6">
          <span
            aria-hidden="true"
            className="mx-auto mb-4 block h-1 w-10 rounded-full bg-bp-border md:hidden"
          />
          {/* Modal Header */}
          <div>
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-bp-warn-soft text-bp-warn md:size-12">
              <AlertCircle className="size-6" />
            </div>
            <h3 className="m-0 text-lg font-bold tracking-[-0.01em] text-bp-text">
              Formani tozalash
            </h3>
            <p className="mb-0 mt-1.5 text-sm text-bp-muted">
              Haqiqatan ham formani tozalamoqchimisiz?
            </p>
          </div>

          {/* Modal Footer — telefonda «Ha, tozala» tepada, to'liq kenglikda */}
          <div className="mt-6 flex flex-col-reverse gap-2.5 md:grid md:grid-cols-2">
            <Button
              variant="secondary"
              onClick={() => setShowConfirm(false)}
              className="max-md:h-12 max-md:text-[15px]"
            >
              Bekor qilish
            </Button>
            <Button
              variant="danger-solid"
              onClick={() => {
                handleDiscard();
                setShowConfirm(false);
              }}
              className="max-md:h-12 max-md:text-[15px]"
            >
              Ha, tozala
            </Button>
          </div>
        </div>
      </Popup>
    </div>
  );
};

export default memo(AddProduct);
