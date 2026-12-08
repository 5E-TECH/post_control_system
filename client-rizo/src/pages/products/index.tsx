import {
  Package,
  Search,
  X,
  Plus,
  Store,
  Loader2,
  ShoppingBag,
  Check,
  ChevronDown,
} from "../../shared/ui/icons";
import { Button, Card, IconTile, PageHeader, cx } from "../../shared/ui/bp";
import { memo, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import Popup from "../../shared/ui/Popup";
import { useMarket } from "../../shared/api/hooks/useMarket/useMarket";
import ProductView from "../../shared/components/product-view";
import { useProduct } from "../../shared/api/hooks/useProduct";
import { useDispatch, useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { debounce } from "../../shared/helpers/DebounceFunc";
import { useProfile } from "../../shared/api/hooks/useProfile";
import { togglePermission } from "../../shared/lib/features/add-order-permission";
import { useTranslation } from "react-i18next";
import { setPage } from "../../shared/lib/features/paginationProductSlice";

/** Filtr maydonlari (market tanlash, qidiruv): 40 px, telefonda 44 px / 16 px. */
const FIELD_ICON =
  "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-bp-faint";
const FIELD_INPUT =
  "h-10 w-full rounded-bp-ctl border border-bp-line bg-bp-card pl-10 pr-3.5 text-sm text-bp-text outline-none transition placeholder:text-bp-faint hover:border-bp-line-hover focus:border-bp-focus focus:shadow-bp-ring max-md:h-11 max-md:text-base";
/** Telefonda tugma 48 px, to'liq kenglikda. */
const BTN_PHONE =
  "max-md:h-12 max-md:w-full max-md:text-[15px] max-md:[&_svg]:size-[18px]";

const Products = () => {
  const { t } = useTranslation("product");
  const [showMarket, setShowMarket] = useState(false);
  const [select, setSelect] = useState<string | null>("");
  const [searchProduct, setSearchProduct] = useState<any>(null);
  const [searchValue, setSearchValue] = useState("");
  const [searchPopup, setSearchPopup] = useState<any>(null);
  const [searchPopupValue, setSearchPopupValue] = useState("");
  const [searchByMarket, setSearchByMarket] = useState<any>(undefined);
  const dispatch = useDispatch();

  const { page, limit } = useSelector(
    (state: RootState) => state.paginationSlice
  );

  useEffect(() => {
    return () => {
      dispatch(togglePermission(false));
      dispatch(setPage(1));
    };
  }, [dispatch]);

  const { id, role } = useSelector((state: RootState) => state.roleSlice);

  const permission = useSelector(
    (state: RootState) => state.togglePermission.value
  );
  const isMarketOrOperator = role === "market" || role === "operator";
  const { refetch } = useProfile().getUser(role === "market");

  const handleCheck = async () => {
    if (role === "market") {
      const res = await refetch();
      const addOrder = res.data.data.add_order;
      if (!addOrder) {
        dispatch(togglePermission(true));
        return;
      }
    }
    navigate(`create/${select}`);
  };

  useEffect(() => {
    if (isMarketOrOperator) {
      setSelect(id);
    }
  }, [role, id]);

  const navigate = useNavigate();

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearchProduct(value);
      }, 500),
    []
  );

  const popupDebouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearchPopup(value);
      }, 500),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchValue(value);
    debouncedSearch(value);
  };

  const handlePopupSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchPopupValue(value);
    popupDebouncedSearch(value);
  };

  const handleNavigate = () => {
    navigate(`create/${select}`);
    setSelect("");
    setShowMarket(false);
  };

  const { getProducts, getMyProducts } = useProduct();
  const { data: productData, isLoading } =
    isMarketOrOperator
      ? getMyProducts({ search: searchProduct, page, limit })
      : getProducts({
          search: searchProduct,
          marketId: searchByMarket,
          page,
          limit,
        });

  const { getMarkets } = useMarket();

  const { data: marketsData, isLoading: marketsLoading } = getMarkets(
    !isMarketOrOperator,
    {
      search: searchPopup,
      limit: 0,
    }
  );

  const { pathname } = useLocation();

  const markets = marketsData?.data?.data || [];

  // Stats
  const totalProducts =
    productData?.data?.total || productData?.data?.products?.length || 0;

  if (pathname.startsWith("/products/create")) return <Outlet />;

  return !permission ? (
    <div className="px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        {/* Header — telefonda tugma sarlavha ostida, to'liq kenglikda */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <PageHeader
            icon={<Package />}
            title={t("title")}
            subtitle="Mahsulotlarni boshqarish"
          />

          <Button
            variant="primary"
            onClick={() => {
              if (isMarketOrOperator) {
                handleCheck();
              } else {
                setShowMarket(true);
              }
            }}
            className={BTN_PHONE}
          >
            <Plus />
            <span>{t("addProduct")}</span>
            <span className="hidden">Qo'shish</span>
          </Button>
        </div>

        {/* Filters + Stats — kompyuterda bir qatorda («Jami» o'ngda),
            telefonda ustma-ust */}
        <Card className="flex flex-col gap-2.5 p-3 md:flex-row md:flex-wrap md:items-center md:gap-3 md:px-4 md:py-3.5">
          {/* Market Filter */}
          {!isMarketOrOperator && (
            <div className="relative min-w-0 md:flex-[1_1_180px] lg:w-[260px] lg:flex-none">
              <Store className={FIELD_ICON} />
              <select
                value={searchByMarket || ""}
                onChange={(e) => setSearchByMarket(e.target.value || undefined)}
                className={cx(FIELD_INPUT, "cursor-pointer appearance-none truncate pr-9")}
              >
                <option value="">{t("placeholder.selectMarket")}</option>
                {markets.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-bp-faint" />
            </div>
          )}

          {/* Search */}
          <div className="relative min-w-0 md:flex-[1_1_180px] lg:w-[300px] lg:flex-none">
            <Search className={FIELD_ICON} />
            <input
              value={searchValue}
              onChange={handleSearchChange}
              className={FIELD_INPUT}
              type="text"
              placeholder={`${t("placeholder.search")}...`}
            />
          </div>

          {/* Stats */}
          <div className="flex items-center gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2 md:ml-auto md:py-1.5 md:pl-2 md:pr-4">
            <IconTile icon={<ShoppingBag />} size="sm" />
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 md:flex-col md:items-start md:gap-0">
              <p className="m-0 text-[13px] text-bp-muted md:text-xs">
                Jami
              </p>
              <p className="m-0 whitespace-nowrap text-base font-bold text-bp-text tabular-nums">
                {totalProducts} ta
              </p>
            </div>
          </div>
        </Card>

        {/* Products Table */}
        <Card className="overflow-hidden">
          {isLoading ? (
            // Skelet qatorlar — jadval/karta o'lchamida (sahifa sakramaydi).
            <div aria-hidden="true" className="animate-pulse">
              <div className="hidden h-10 bg-bp-head md:block" />
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 border-t border-bp-border px-3.5 py-3 first:border-t-0 md:h-14 md:gap-4 md:px-4 md:py-2 md:first:border-t"
                >
                  <span className="hidden h-3 w-5 shrink-0 rounded-md bg-bp-skel md:block" />
                  <span className="size-11 shrink-0 rounded-bp-in bg-bp-skel md:size-10" />
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="h-3 w-3/5 rounded-md bg-bp-skel md:w-56" />
                    <span className="h-2.5 w-2/5 rounded-md bg-bp-skel md:hidden" />
                  </span>
                  <span className="hidden h-3 w-28 shrink-0 rounded-md bg-bp-skel md:block" />
                  <span className="size-8 shrink-0 rounded-bp-ctl bg-bp-skel" />
                  <span className="size-8 shrink-0 rounded-bp-ctl bg-bp-skel" />
                </div>
              ))}
            </div>
          ) : (
            <ProductView
              data={productData?.data?.products || productData?.data?.items}
              total={productData?.data?.total}
            />
          )}
        </Card>

        {/* Market Selection Modal */}
        <Popup isShow={showMarket} onClose={() => setShowMarket(false)} sheetOnPhone>
          <div className="relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[24px] border border-bp-border bg-bp-card text-bp-text shadow-bp-pop md:max-h-[85vh] md:w-[512px] md:max-w-[calc(100vw-48px)] md:rounded-bp-card">
            <span
              aria-hidden="true"
              className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-bp-border md:hidden"
            />
            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-2 md:border-b md:border-bp-border md:px-5 md:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <IconTile icon={<Store />} className="max-md:size-9" />
                <h2 className="m-0 truncate text-[17px] font-bold tracking-[-0.01em] text-bp-text">
                  {t("placeholder.selectMarket")}
                </h2>
              </div>
              <button
                onClick={() => setShowMarket(false)}
                className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-text transition-colors hover:border-bp-line-hover hover:bg-bp-strip md:size-[34px] md:border-transparent md:bg-transparent md:text-bp-faint md:hover:border-transparent md:hover:bg-bp-sub md:hover:text-bp-text"
              >
                <X className="size-[18px]" />
              </button>
            </div>

            {/* Search */}
            <div className="shrink-0 px-4 pb-3 md:border-b md:border-bp-border md:px-5 md:py-3.5">
              <div className="relative">
                <Search className={FIELD_ICON} />
                <input
                  type="text"
                  value={searchPopupValue}
                  onChange={handlePopupSearchChange}
                  placeholder={`${t("placeholder.search")}...`}
                  className={FIELD_INPUT}
                />
              </div>
            </div>

            {/* Markets List */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {marketsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="size-8 animate-spin text-bp-brand" />
                </div>
              ) : markets.length === 0 ? (
                <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
                  <span className="flex size-16 items-center justify-center rounded-full bg-bp-sub text-bp-faint">
                    <Store className="size-7" />
                  </span>
                  <p className="m-0 text-sm text-bp-muted">
                    Market topilmadi
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-1 px-4 pb-2 md:p-2">
                  {markets.map((item: any, index: number) => {
                    const isSelected = item.id === select;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelect(isSelected ? null : item.id)}
                        className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-bp-in border-2 px-3 py-2 transition-colors md:min-h-0 md:py-2.5 ${
                          isSelected
                            ? "border-bp-focus bg-bp-brand-soft"
                            : "border-transparent hover:bg-bp-sub"
                        }`}
                      >
                        <div
                          className={`flex size-9 shrink-0 items-center justify-center rounded-bp-seg text-[13px] font-semibold tabular-nums md:size-8 ${
                            isSelected
                              ? "bp-primary"
                              : "bg-bp-sub text-bp-muted"
                          }`}
                        >
                          {isSelected ? (
                            <Check className="size-4" />
                          ) : (
                            index + 1
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <p
                            className={`m-0 truncate text-sm font-semibold ${
                              isSelected
                                ? "text-bp-brand-ink"
                                : "text-bp-text"
                            }`}
                          >
                            {item.name}
                          </p>
                          {item.phone_number && (
                            <p className="m-0 truncate text-xs text-bp-muted tabular-nums">
                              {item.phone_number}
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <div className="bp-primary flex size-6 shrink-0 items-center justify-center rounded-full md:size-[22px]">
                            <Check className="size-3.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer — telefonda «Tanlash» tepada, to'liq kenglikda */}
            <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-bp-border px-4 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-3 md:flex-row md:items-center md:justify-end md:px-5 md:py-3.5">
              <Button
                variant="secondary"
                onClick={() => setShowMarket(false)}
                className={BTN_PHONE}
              >
                Bekor qilish
              </Button>
              <Button
                variant="primary"
                onClick={handleNavigate}
                disabled={!select}
                className={BTN_PHONE}
              >
                {t("popup.tanlash")}
              </Button>
            </div>
          </div>
        </Popup>
      </div>
    </div>
  ) : (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md p-6 text-center md:p-8">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-bp-bad-soft text-bp-bad">
          <X className="size-8" />
        </div>
        <h2 className="m-0 mb-2 text-lg font-bold tracking-[-0.01em] text-bp-text">
          Ruxsat yo'q
        </h2>
        <p className="m-0 text-sm text-bp-muted">
          Sizda mahsulot qo'shish huquqi yo'q
        </p>
      </Card>
    </div>
  );
};

export default memo(Products);
