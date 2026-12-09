import { memo, type FC } from "react";
import admin from "../../../../shared/assets/users/choose-admin.svg";

interface Props {
  className?: string;
  title: string;
  body?: string;
}

const ChooseUser: FC<Props> = ({ title, body }) => {
  return (
    <div
      className={`flex select-none items-center justify-between rounded-bp-seg text-bp-text`}
    >
      <div>
        <img src={admin} alt="" />
      </div>
      <div className="flex flex-col items-center justify-center">
        <h1 className="m-0 py-3 text-base font-semibold">{title}</h1>
        <p className="m-0 text-center text-sm text-bp-muted">{body}</p>
      </div>
    </div>
  );
};

export default memo(ChooseUser);
