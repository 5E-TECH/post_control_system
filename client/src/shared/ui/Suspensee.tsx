import { memo } from 'react';
import LogoSus from '../assets/logo.svg';
import { motion } from 'framer-motion';

const Suspense = () => {
  return (
    <div className="w-full h-screen flex items-center justify-center bg-transparent">
      {/* Okean: och moviy doira, atrofida sahifa rangidagi halqa. */}
      <div className="flex size-40 items-center justify-center rounded-full bg-bp-brand-soft shadow-[0_0_0_14px_var(--bp-sub)] md:size-52 md:shadow-[0_0_0_18px_var(--bp-sub)]">
        <motion.img
          src={LogoSus}
          alt="Loading Logo"
          className="size-[92px] md:size-[120px] lg:size-[132px]"
          initial={{ scale: 0.8, opacity: 0.7 }}
          animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
          transition={{
            duration: 1.5,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      </div>
    </div>
  );
};

export default memo(Suspense);
