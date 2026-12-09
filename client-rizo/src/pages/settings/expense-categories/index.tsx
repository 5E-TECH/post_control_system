import { useState } from "react";
import { Popconfirm, Spin, message } from "antd";
import { Lock, Pencil, Plus, Tag, Trash2, X, XCircle } from "../../../shared/ui/icons";
import {
  useExpenseCategories,
  type ExpenseCategory,
} from "../../../shared/api/hooks/useExpenseCategories";
import Popup from "../../../shared/ui/Popup";
import { Button, EmptyState, FIELD, Pill, cx } from "../../../shared/ui/bp";

/**
 * «Sozlamalar → Xarajat kategoriyalari» (FAQAT SUPERADMIN).
 *
 * Asosiy kassadan qo'lda chiqim qilinganda tanlanadigan ro'yxat. Standart
 * kategoriyalar (qulf belgisi) o'zgarmaydi; superadmin qo'shganlarini
 * tahrirlash va o'chirish mumkin. O'chirilgani tarixdagi chiqimlarda o'z
 * nomi bilan qoladi.
 *
 * Server flagi (`FEATURE_EXPENSE_CATEGORIES`) o'chiq bo'lsa — bo'lim menyuda
 * ko'rinmaydi, to'g'ridan-to'g'ri ochilsa ogohlantirish chiqadi.
 */

const errorMessage = (err: unknown, fallback: string) => {
  const msg = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(", ");
  return typeof msg === "string" && msg ? msg : fallback;
};

/** Oyna bo'laklari — kassa oynalari bilan bir xil «Okean» joylashuvi. */
const DLG = {
  panel:
    "flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-bp-card text-bp-text shadow-bp-pop md:max-h-[90vh] md:w-[440px] md:max-w-[calc(100vw-48px)] md:rounded-2xl md:border md:border-bp-border",
  grip: "mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden",
  head: "flex shrink-0 items-start justify-between gap-3 border-b border-bp-border px-4 py-3 md:px-6 md:pb-4 md:pt-5",
  title: "m-0 text-[17px] font-bold leading-snug tracking-[-0.01em] md:text-lg",
  icon: "bp-focus flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text md:size-9",
  body: "flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 md:gap-4 md:px-6 md:py-5",
  foot: "grid shrink-0 grid-cols-2 gap-2.5 border-t border-bp-border bg-bp-card px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-3 md:flex md:justify-end md:bg-bp-strip md:px-6 md:py-4",
  label: "mb-1.5 block text-[13px] font-semibold text-bp-text",
  hint: "mt-1 text-xs text-bp-faint",
};

type Draft = { id: string | null; name: string; description: string };
const EMPTY_DRAFT: Draft = { id: null, name: "", description: "" };

function CategoryDialog({
  draft,
  onChange,
  onClose,
  onSubmit,
  saving,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
}) {
  const isEdit = Boolean(draft.id);
  const canSave = draft.name.trim().length > 0 && !saving;
  return (
    <Popup isShow onClose={onClose} sheetOnPhone>
      <form
        className={DLG.panel}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSubmit();
        }}
      >
        <span aria-hidden="true" className={DLG.grip} />
        <div className={DLG.head}>
          <h2 className={DLG.title}>{isEdit ? "Kategoriyani tahrirlash" : "Yangi kategoriya"}</h2>
          <button type="button" aria-label="Yopish" onClick={onClose} className={DLG.icon}>
            <X className="size-[18px] md:size-4" />
          </button>
        </div>
        <div className={DLG.body}>
          <div>
            <label htmlFor="expense-category-name" className={DLG.label}>
              Nomi <span className="text-bp-danger">*</span>
            </label>
            <input
              id="expense-category-name"
              autoFocus
              maxLength={100}
              value={draft.name}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
              placeholder="Masalan: Kuryerlar formasi"
              className={cx(FIELD, "h-11 w-full max-md:h-12 max-md:text-base")}
            />
          </div>
          <div>
            <label htmlFor="expense-category-description" className={DLG.label}>
              Tavsif
            </label>
            <input
              id="expense-category-description"
              maxLength={500}
              value={draft.description}
              onChange={(e) => onChange({ ...draft, description: e.target.value })}
              placeholder="Nimalar kiradi (ixtiyoriy)"
              className={cx(FIELD, "h-11 w-full max-md:h-12 max-md:text-base")}
            />
            <p className={DLG.hint}>Chiqim oynasida nom ostida ko'rinadi.</p>
          </div>
        </div>
        <div className={DLG.foot}>
          <Button type="button" variant="secondary" size="lg" className="md:h-10 md:px-4 md:text-sm" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button type="submit" variant="primary" size="lg" className="md:h-10 md:px-4 md:text-sm" disabled={!canSave}>
            {saving ? "Saqlanmoqda..." : "Saqlash"}
          </Button>
        </div>
      </form>
    </Popup>
  );
}

function CategoryRow({
  category,
  onEdit,
  onDelete,
  deleting,
}: {
  category: ExpenseCategory;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  return (
    <li className="flex items-center gap-3 border-t border-bp-border px-3.5 py-3 first:border-t-0 md:px-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-bp-text">{category.name}</span>
          {category.is_default && (
            <Pill tone="neutral" title="Standart kategoriya — o'zgartirib bo'lmaydi">
              <Lock className="size-3" />
              Standart
            </Pill>
          )}
        </div>
        {category.description && (
          <p className="m-0 mt-0.5 truncate text-xs text-bp-muted">{category.description}</p>
        )}
      </div>
      {!category.is_default && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={`${category.name} — tahrirlash`}
            title="Tahrirlash"
            onClick={onEdit}
            className="bp-focus flex size-10 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:text-bp-text md:size-9"
          >
            <Pencil className="size-4" />
          </button>
          <Popconfirm
            title="Kategoriyani o'chirasizmi?"
            description="Tarixdagi chiqimlarda nomi saqlanib qoladi."
            okText="O'chirish"
            cancelText="Bekor qilish"
            okButtonProps={{ danger: true, loading: deleting }}
            onConfirm={onDelete}
          >
            <button
              type="button"
              aria-label={`${category.name} — o'chirish`}
              title="O'chirish"
              className="bp-focus flex size-10 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-danger-line bg-bp-card text-bp-danger transition-colors hover:border-bp-danger hover:bg-bp-danger-soft-hover md:size-9"
            >
              <Trash2 className="size-4" />
            </button>
          </Popconfirm>
        </div>
      )}
    </li>
  );
}

export default function ExpenseCategoriesSettings() {
  const { enabled, categories, isLoading, isError, create, update, remove } = useExpenseCategories();
  const [draft, setDraft] = useState<Draft | null>(null);

  const saving = create.isPending || update.isPending;
  const custom = categories.filter((c) => !c.is_default).length;

  const onSubmit = async () => {
    if (!draft) return;
    const payload = { name: draft.name.trim(), description: draft.description.trim() };
    try {
      if (draft.id) {
        await update.mutateAsync({ id: draft.id, data: payload });
        message.success("Kategoriya saqlandi");
      } else {
        await create.mutateAsync(payload);
        message.success("Kategoriya qo'shildi");
      }
      setDraft(null);
    } catch (err) {
      message.error(errorMessage(err, "Saqlab bo'lmadi"));
    }
  };

  const onDelete = async (c: ExpenseCategory) => {
    try {
      await remove.mutateAsync(c.id);
      message.success(`«${c.name}» o'chirildi`);
    } catch (err) {
      message.error(errorMessage(err, "O'chirib bo'lmadi"));
    }
  };

  return (
    <div className="flex flex-col gap-[18px] text-bp-text">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="bp-primary flex size-9 shrink-0 items-center justify-center rounded-bp-in md:size-10">
            <Tag className="size-[18px] md:size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="m-0 text-[17px] font-bold tracking-[-0.02em] text-bp-text md:text-lg">
              Xarajat kategoriyalari
            </h2>
            <p className="m-0 text-[13px] leading-snug text-bp-muted">
              Kassadan qo'lda chiqimda tanlanadi; moliyaviy hisobot shular bo'yicha
            </p>
          </div>
        </div>
        {enabled && (
          <Button variant="primary" className="max-md:h-11 max-md:w-full" onClick={() => setDraft(EMPTY_DRAFT)}>
            <Plus />
            Kategoriya qo'shish
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spin />
        </div>
      ) : isError ? (
        <div role="alert" className="flex items-center gap-3 rounded-bp-in bg-bp-bad-soft px-4 py-3.5 text-sm font-semibold text-bp-bad">
          <XCircle className="size-[18px] shrink-0" />
          Kategoriyalarni yuklab bo'lmadi
        </div>
      ) : !enabled ? (
        <div className="rounded-bp-card border border-bp-border">
          <EmptyState
            icon={<Tag />}
            title="Bu serverda yoqilmagan"
            description="Xarajat kategoriyalari FEATURE_EXPENSE_CATEGORIES sozlamasi bilan yoqiladi."
          />
        </div>
      ) : (
        <>
          <p className="m-0 text-xs text-bp-faint">
            {categories.length} ta kategoriya · {custom} tasi siz qo'shgan
          </p>
          <ul className="m-0 list-none overflow-hidden rounded-bp-card border border-bp-border bg-bp-card p-0">
            {categories.map((c) => (
              <CategoryRow
                key={c.id}
                category={c}
                onEdit={() => setDraft({ id: c.id, name: c.name, description: c.description ?? "" })}
                onDelete={() => onDelete(c)}
                deleting={remove.isPending && remove.variables === c.id}
              />
            ))}
          </ul>
        </>
      )}

      {draft && (
        <CategoryDialog
          draft={draft}
          onChange={setDraft}
          onClose={() => setDraft(null)}
          onSubmit={onSubmit}
          saving={saving}
        />
      )}
    </div>
  );
}
