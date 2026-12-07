import { memo, type FC } from "react";
import { useNavigate } from "react-router-dom";
import { buildAdminPath } from "../../../../shared/const";

interface Props {
  text: string;
  className?: string;
}

const Button: FC<Props> = ({ text, className }) => {
  const navigate = useNavigate();

  return (
    <div onClick={() => navigate(buildAdminPath("all-users/create-user"))}>
      <button
        className={`bp-primary bp-focus inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-bp-ctl px-4 text-sm font-semibold shadow-bp-brand transition-colors hover:bg-bp-primary-hover ${className}`}
      >
        {text}
      </button>
    </div>
  );
};

export default memo(Button);
