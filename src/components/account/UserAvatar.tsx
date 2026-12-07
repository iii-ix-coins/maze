type UserAvatarProps = {
  size?: 'small' | 'large';
  label?: string;
};

const DEFAULT_AVATAR_SRC = '/css/images/profile/avatar.png';

export function UserAvatar({ size = 'small', label = 'User avatar' }: UserAvatarProps) {
  return (
    <span className={`user-avatar user-avatar--${size}`} role="img" aria-label={label}>
      <img
        src={DEFAULT_AVATAR_SRC}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    </span>
  );
}
