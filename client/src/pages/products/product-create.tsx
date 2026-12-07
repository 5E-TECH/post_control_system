import React, { type FC } from "react";
import AddProduct from "./components";
import { useNavigate, useParams } from "react-router-dom";
import ProductView from "../../shared/components/product-view";
import { useProduct } from "../../shared/api/hooks/useProduct";
import { useSelector } from "react-redux";
import type { RootState } from "../../app/store";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Package, Store, ShoppingBag } from "../../shared/ui/icons";
import { Card, CardHeader, IconTile } from "../../shared/ui/bp";

const ProductsCreate: FC = () => {
  const { t } = useTranslation("product");
  const { id } = useParams();
  const navigate = useNavigate();

  const { role } = useSelector((state: RootState) => state.roleSlice);
  const { page, limit } = useSelector(
    (state: RootState) => state.paginationSlice
  );

  const { getMyProducts, getProductsByMarket } = useProduct();
  const { data } =
    role === "market" || role === "operator"
      ? getMyProducts()
      : getProductsByMarket(id, true, { page, limit });

  // Data strukturasini aniqlash - API {data: {products: [...]}} formatida qaytaradi
  const products = Array.isArray(data?.data?.products)
    ? data.data.products
    : Array.isArray(data?.data?.data)
      ? data.data.data
      : Array.isArray(data?.data)
        ? data.data
        : [];

  const marketName = products?.[0]?.user?.name || "";
  const productsCount = products?.length || 0;
  const totalProducts = data?.data?.total || productsCount;

  return (
    <div className="px-4 pb-6 pt-[18px] md:p-5 lg:px-7 lg:pb-8 lg:pt-6">
      <div className="flex flex-col gap-4 lg:gap-5">
        {/* Header — telefonda «Mahsulotlar» soni sarlavha ostida, to'liq kenglikda */}
        <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-2.5 md:gap-3">
            <button
              onClick={() => navigate("/products")}
              className="bp-focus flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-bp-ctl border border-bp-line bg-bp-card text-bp-muted transition-colors hover:border-bp-line-hover hover:bg-bp-strip hover:text-bp-text md:size-10"
            >
              <ArrowLeft className="size-[18px]" />
            </button>
            <IconTile icon={<Package />} tone="gradient" size="lg" className="max-md:hidden" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1 className="m-0 truncate text-xl font-bold leading-tight tracking-[-0.02em] text-bp-text md:text-[22px]">
                {t("add")}
              </h1>
              {marketName && (
                <p className="m-0 flex items-center gap-1.5 truncate text-[13px] text-bp-muted">
                  <Store className="size-3.5 shrink-0" />
                  <span className="truncate">{marketName}</span>
                </p>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="flex shrink-0 items-center">
            <div className="flex w-full items-center gap-2.5 rounded-bp-in border border-bp-border bg-bp-card-2 px-3 py-2 md:w-auto md:py-1.5 md:pl-2 md:pr-4">
              <IconTile icon={<ShoppingBag />} size="sm" />
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2 md:flex-col md:items-start md:gap-0">
                <p className="m-0 text-[13px] text-bp-muted md:text-xs">Mahsulotlar</p>
                <p className="m-0 whitespace-nowrap text-[15px] font-bold text-bp-text tabular-nums">{productsCount} ta</p>
              </div>
            </div>
          </div>
        </div>

        {/* Add Product Form */}
        <div>
          <AddProduct />
        </div>

        {/* Existing Products */}
        <Card className="overflow-hidden">
          <CardHeader
            icon={<ShoppingBag />}
            title="Mavjud mahsulotlar"
            subtitle="Bu marketga tegishli barcha mahsulotlar"
            className="max-md:px-4 max-md:py-3.5"
          />
          <ProductView
            data={products}
            total={totalProducts}
          />
        </Card>
      </div>
    </div>
  );
};

export default React.memo(ProductsCreate);
