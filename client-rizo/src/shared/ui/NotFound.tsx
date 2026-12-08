import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { buildAdminPath } from '../const';
import { House } from './icons';

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-bp-page px-6 py-12 text-center text-bp-text max-md:items-stretch max-md:px-4 max-md:py-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-[560px] -translate-x-1/2 -translate-y-[58%] rounded-full bg-bp-brand-soft opacity-80 max-md:top-[46%] max-md:size-[340px]"
      />
      {/* Telefonda matn markazda, tugma pastda (dizayn). */}
      <div className="relative flex flex-col items-center max-md:flex-1 max-md:justify-center">
      <motion.h1
        className="m-0 bg-bp-primary bg-clip-text text-[168px] leading-none font-extrabold tracking-[0.06em] text-transparent max-md:text-[112px]"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 80 }}
      >
        404
      </motion.h1>

      <motion.h2
        className="m-0 mt-6 text-[30px] font-bold tracking-[-0.01em] max-md:mt-5 max-md:text-2xl"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        Sahifa topilmadi
      </motion.h2>

      <motion.p
        className="m-0 mt-2.5 max-w-[448px] text-[15px] leading-[1.55] text-bp-muted max-md:max-w-[320px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
      >
        Kechirasiz, siz qidirayotgan sahifa mavjud emas yoki o‘chirilgan.
      </motion.p>
      </div>

      <motion.div
        className="relative mt-8 max-md:mt-0"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9 }}
      >
        <Link
          to={buildAdminPath()}
          className="bp-primary bp-focus inline-flex h-[52px] items-center justify-center gap-2 rounded-bp-ctl px-7 text-base font-bold no-underline shadow-bp-brand transition-colors hover:bg-bp-primary-hover hover:text-white max-md:flex max-md:h-12 max-md:w-full"
        >
          <House className="size-[18px] shrink-0" />
          <span>
            Bosh sahifaga qaytish
          </span>
        </Link>
      </motion.div>
    </div>
  );
}
