import { memo, useEffect, useMemo, useState } from "react";
import { useProduct } from "../../../../shared/api/hooks/useProduct";
import { useDispatch, useSelector } from "react-redux";
import { setOrderItems } from "../../../../shared/lib/features/customer_and_market-id";
import type { RootState } from "../../../../app/store";
import { debounce } from "../../../../shared/helpers/DebounceFunc";
import { useTranslation } from "react-i18next";
import { DEFAULT_PRODUCT_IMAGE } from "../../../../shared/const";
import {
  Package,
  Plus,
  Trash2,
  Search,
  Minus,
  ShoppingBag,
} from "../../../../shared/ui/icons";
import { Select, Empty } from "antd";
import { Card, IconTile } from "../../../../shared/ui/bp";

export interface IOrderItems {
  product_id: string | undefined;
  quantity: number | string;
  search?: string;
  product_name?: string;
  product_image?: string;
}

const OrderItems = () => {
  const user = useSelector((state: RootState) => state.roleSlice);
  const { t } = useTranslation("createOrder");
  const [formDataList, setFormDataList] = useState<IOrderItems[]>([]);
  const [searchValue, setSearchValue] = useState("");
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [selectKey, setSelectKey] = useState(0); // Force re-render Select after selection

  const market = JSON.parse(localStorage.getItem("market") ?? "null");
  const marketId = market?.id;
  const { getProductsByMarket, getMyProducts } = useProduct();

  // limit: 0 -> backend BARCHA mahsulotni qaytaradi (getSafeLimit: 0 => MAX_FETCH_ALL).
  // Pagination YO'Q: 100+ mahsulot bo'lsa ham hammasi yuklanadi, operator qidirib
  // yoki tanlab topadi (Select showSearch client tomonda filtrlaydi).
  const myProductsQuery = getMyProducts(
    { limit: 0 },
    user.role === "market" || user.role === "operator"
  );

  const marketProductsQuery = getProductsByMarket(
    marketId as string,
    user.role !== "market" && user.role !== "operator",
    { limit: 0 }
  );

  const data =
    user.role === "market" || user.role === "operator"
      ? myProductsQuery.data
      : marketProductsQuery.data;

  const allProducts = data?.data?.products || [];

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearchValue(value);
      }, 300),
    []
  );

  // Filter products based on search
  const filteredProducts = useMemo(() => {
    if (!searchValue) return allProducts;
    return allProducts.filter((product: any) =>
      product.name.toLowerCase().includes(searchValue.toLowerCase())
    );
  }, [allProducts, searchValue]);

  // Get already selected product IDs
  const selectedProductIds = useMemo(
    () => formDataList.map((item) => item.product_id).filter(Boolean),
    [formDataList]
  );

  const dispatch = useDispatch();

  // Dispatch changes to redux
  const dispatchChanges = (list: IOrderItems[]) => {
    dispatch(
      setOrderItems(
        list.map((item) => ({
          product_id: item.product_id,
          quantity: Number(item.quantity) || 0,
        }))
      )
    );
  };

  // Add product to list (or merge if already exists)
  const handleAddProduct = (productId: string) => {
    const product = allProducts.find((p: any) => p.id === productId);
    if (!product) return;

    // Check if product already exists in list
    const existingIndex = formDataList.findIndex(
      (item) => item.product_id === productId
    );

    if (existingIndex !== -1) {
      // Merge: increment quantity
      const updatedList = [...formDataList];
      updatedList[existingIndex] = {
        ...updatedList[existingIndex],
        quantity: Number(updatedList[existingIndex].quantity) + 1,
      };
      setFormDataList(updatedList);
      dispatchChanges(updatedList);
    } else {
      // Add new item
      const newItem: IOrderItems = {
        product_id: productId,
        quantity: 1,
        product_name: product.name,
        product_image: product.image_url,
      };
      const updatedList = [...formDataList, newItem];
      setFormDataList(updatedList);
      dispatchChanges(updatedList);
    }

    setSearchValue("");
    setIsSelectOpen(false);
    setSelectKey((prev) => prev + 1); // Reset Select component
  };

  // Update quantity
  const handleQuantityChange = (index: number, newQuantity: number) => {
    if (newQuantity < 1) newQuantity = 1;
    if (newQuantity > 99) newQuantity = 99;

    const updatedList = [...formDataList];
    updatedList[index] = { ...updatedList[index], quantity: newQuantity };
    setFormDataList(updatedList);
    dispatchChanges(updatedList);
  };

  // Remove item
  const removeItem = (index: number) => {
    const updatedList = formDataList.filter((_, i) => i !== index);
    setFormDataList(updatedList);
    dispatchChanges(updatedList);
  };

  // Load from redux on mount
  const orderItems = useSelector(
    (state: RootState) => state.setCustomerData.orderItems
  );

  useEffect(() => {
    if (orderItems && orderItems.length > 0) {
      // Enrich with product details
      const enrichedItems = orderItems.map((item: any) => {
        const product = allProducts.find((p: any) => p.id === item.product_id);
        return {
          ...item,
          product_name: product?.name || "",
          product_image: product?.image_url || "",
        };
      });
      setFormDataList(enrichedItems);
    } else {
      // Clear local state when redux orderItems is cleared
      setFormDataList([]);
    }
  }, [orderItems, allProducts]);

  // Calculate totals
  const totalItems = formDataList.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0
  );

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="border-b border-bp-border px-4 py-4 md:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <IconTile icon={<ShoppingBag />} tone="gradient" />
            <div className="min-w-0">
              <h2 className="m-0 text-base font-bold tracking-[-0.02em] text-bp-text">
                {t("orderItems.title")}
              </h2>
              <p className="m-0 text-xs text-bp-muted">
                {formDataList.length > 0
                  ? `${formDataList.length} xil mahsulot, ${totalItems} dona`
                  : "Mahsulot qo'shing"}
              </p>
            </div>
          </div>
          {formDataList.length > 0 && (
            <div className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-full bg-bp-brand-soft px-3 text-bp-brand-ink">
              <Package className="size-3.5" />
              <span className="whitespace-nowrap text-xs font-semibold bp-num">
                {totalItems} dona
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Product Search/Add */}
      <div className="border-b border-bp-border bg-bp-strip px-4 py-4 md:px-5">
        <div className="relative">
          <div className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2">
            <Search className="size-[18px] text-bp-faint" />
          </div>
          <Select
            showSearch
            key={`product-select-${selectKey}`}
            open={isSelectOpen}
            onDropdownVisibleChange={setIsSelectOpen}
            value={undefined}
            placeholder={t("orderItems.selectProduct")}
            className="h-12! w-full max-md:text-base! [&_.ant-select-selection-search-input]:h-full! max-md:[&_.ant-select-selection-search-input]:text-base! [&_.ant-select-selector]:rounded-bp-ctl! [&_.ant-select-selector]:pl-10!"
            onSearch={debouncedSearch}
            onChange={handleAddProduct}
            filterOption={false}
            notFoundContent={
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Mahsulot topilmadi"
              />
            }
            dropdownRender={(menu) => (
              <div className="bg-bp-card">{menu}</div>
            )}
          >
            {filteredProducts.map((product: any) => {
              const isSelected = selectedProductIds.includes(product.id);
              return (
                <Select.Option
                  key={product.id}
                  value={product.id}
                  disabled={false}
                >
                  <div className="flex items-center gap-3 py-1">
                    <img
                      src={product.image_url || DEFAULT_PRODUCT_IMAGE}
                      alt={product.name}
                      className="size-10 shrink-0 rounded-bp-ctl bg-bp-sub object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate font-semibold text-bp-text">
                        {product.name}
                      </p>
                      {isSelected && (
                        <p className="m-0 whitespace-normal text-xs text-bp-brand-ink">
                          Allaqachon qo'shilgan (yana qo'shish mumkin)
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <div className="size-2 shrink-0 rounded-full bg-bp-focus"></div>
                    )}
                  </div>
                </Select.Option>
              );
            })}
          </Select>
        </div>
      </div>

      {/* Items List */}
      <div className="px-4 pb-5 pt-4 md:px-5">
        {formDataList.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <div className="mb-2 flex size-14 items-center justify-center rounded-[10px] bg-bp-sub text-bp-faint">
              <Package className="size-[26px]" />
            </div>
            <p className="m-0 text-sm text-bp-muted">
              Hali mahsulot qo'shilmagan
            </p>
            <p className="m-0 text-xs text-bp-faint">
              Yuqoridagi qidiruv orqali mahsulot qo'shing
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {formDataList.map((item, index) => (
              <div
                key={`${item.product_id}-${index}`}
                className="rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2.5 transition-colors"
              >
                {/* Mobile Layout */}
                <div className="flex flex-col gap-2.5 md:hidden">
                  {/* Top row: Image + Name + Delete */}
                  <div className="flex items-center gap-3">
                    <img
                      src={item.product_image || DEFAULT_PRODUCT_IMAGE}
                      alt={item.product_name}
                      className="size-12 shrink-0 rounded-bp-in bg-bp-sub object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="m-0 font-semibold leading-tight text-bp-text" title={item.product_name}>
                        {item.product_name || "Noma'lum mahsulot"}
                      </p>
                      <p className="m-0 mt-0.5 text-xs text-bp-muted">
                        {t("orderItems.item")} #{index + 1}
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(index)}
                      className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-bad-soft text-bp-danger"
                    >
                      <Trash2 className="size-[18px]" />
                    </button>
                  </div>

                  {/* Bottom row: Quantity Controls */}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() =>
                        handleQuantityChange(index, Number(item.quantity) - 1)
                      }
                      disabled={Number(item.quantity) <= 1}
                      className={`bp-focus flex size-11 items-center justify-center rounded-bp-ctl transition-colors ${
                        Number(item.quantity) <= 1
                          ? "cursor-not-allowed bg-bp-sub text-bp-dis-fg"
                          : "cursor-pointer bg-bp-sub text-bp-text hover:bg-bp-dis-bg"
                      }`}
                    >
                      <Minus className="size-[18px]" />
                    </button>

                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 1;
                        handleQuantityChange(index, val);
                      }}
                      className="h-11 w-14 rounded-bp-ctl border border-bp-line bg-bp-card text-center text-base font-bold text-bp-text outline-none transition bp-num focus:border-bp-focus focus:shadow-bp-ring"
                      min={1}
                      max={99}
                    />

                    <button
                      onClick={() =>
                        handleQuantityChange(index, Number(item.quantity) + 1)
                      }
                      disabled={Number(item.quantity) >= 99}
                      className={`bp-focus flex size-11 items-center justify-center rounded-bp-ctl transition-colors ${
                        Number(item.quantity) >= 99
                          ? "cursor-not-allowed bg-bp-sub text-bp-dis-fg"
                          : "cursor-pointer bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press"
                      }`}
                    >
                      <Plus className="size-[18px]" />
                    </button>
                  </div>
                </div>

                {/* Desktop Layout */}
                <div className="hidden items-center gap-3 md:flex">
                  {/* Product Image */}
                  <img
                    src={item.product_image || DEFAULT_PRODUCT_IMAGE}
                    alt={item.product_name}
                    className="size-14 shrink-0 rounded-bp-in bg-bp-sub object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = DEFAULT_PRODUCT_IMAGE;
                    }}
                  />

                  {/* Product Info */}
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate font-semibold text-bp-text">
                      {item.product_name || "Noma'lum mahsulot"}
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-bp-muted">
                      {t("orderItems.item")} #{index + 1}
                    </p>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        handleQuantityChange(index, Number(item.quantity) - 1)
                      }
                      disabled={Number(item.quantity) <= 1}
                      className={`bp-focus flex size-8 items-center justify-center rounded-bp-ctl transition-colors ${
                        Number(item.quantity) <= 1
                          ? "cursor-not-allowed bg-bp-sub text-bp-dis-fg"
                          : "cursor-pointer bg-bp-sub text-bp-text hover:bg-bp-dis-bg"
                      }`}
                    >
                      <Minus className="size-4" />
                    </button>

                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 1;
                        handleQuantityChange(index, val);
                      }}
                      className="h-8 w-12 rounded-bp-ctl border border-bp-line bg-bp-card text-center text-sm font-bold text-bp-text outline-none transition bp-num focus:border-bp-focus focus:shadow-bp-ring"
                      min={1}
                      max={99}
                    />

                    <button
                      onClick={() =>
                        handleQuantityChange(index, Number(item.quantity) + 1)
                      }
                      disabled={Number(item.quantity) >= 99}
                      className={`bp-focus flex size-8 items-center justify-center rounded-bp-ctl transition-colors ${
                        Number(item.quantity) >= 99
                          ? "cursor-not-allowed bg-bp-sub text-bp-dis-fg"
                          : "cursor-pointer bg-bp-brand-soft text-bp-brand-ink hover:bg-bp-brand-press"
                      }`}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>

                  {/* Delete Button */}
                  <button
                    onClick={() => removeItem(index)}
                    className="bp-focus flex size-8 cursor-pointer items-center justify-center rounded-bp-ctl bg-bp-bad-soft text-bp-danger transition-colors hover:bg-bp-danger-soft-hover"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add More Button */}
        {formDataList.length > 0 && (
          <button
            onClick={() => setIsSelectOpen(true)}
            className="bp-focus mt-2.5 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl border-[1.5px] border-dashed border-bp-border text-sm font-semibold text-bp-muted transition-colors hover:border-bp-focus hover:text-bp-brand-ink max-md:h-12"
          >
            <Plus className="size-4" />
            {t("orderItems.addAnotherItem")}
          </button>
        )}
      </div>
    </Card>
  );
};

export default memo(OrderItems);
