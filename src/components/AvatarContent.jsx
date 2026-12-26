import { isImageAvatar } from "../lib/constants";

/** Содержимое аватара: фото (ссылка или data URL) либо эмодзи. */
export default function AvatarContent({ value, fallback = "🙂" }) {
  if (isImageAvatar(value)) return <img className="avatar-img" src={value} alt="" />;
  return value || fallback;
}
