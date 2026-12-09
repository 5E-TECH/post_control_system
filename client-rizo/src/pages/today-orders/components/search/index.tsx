import { memo } from 'react';
import { useTranslation } from 'react-i18next';

const Search = () => {
  const { t } = useTranslation("todayOrderList");
  
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-7">
        <h2 className='m-0 text-[22px] font-bold leading-tight tracking-[-0.02em] text-bp-text'>{t("title")}</h2>
      <form action="" className="w-full md:w-72">
        <div className='rounded-bp-ctl border border-bp-line bg-bp-card transition hover:border-bp-line-hover focus-within:border-bp-focus focus-within:shadow-bp-ring'>
            <input className='h-12 w-full rounded-bp-ctl bg-transparent px-3.5 text-base text-bp-text outline-none placeholder:text-bp-faint md:h-10 md:text-sm' type="text" placeholder={t("placeholder.search")}/>
        </div>
      </form>
    </div>
  );
};

export default memo(Search);