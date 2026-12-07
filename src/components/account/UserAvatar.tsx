type UserAvatarProps = {
  size?: 'small' | 'large';
  label?: string;
  src?: string | null;
  shape?: 'circle' | 'square';
  className?: string;
};

const DEFAULT_AVATAR_SRC = '/css/images/profile/avatar.png';

export function UserAvatar({ size = 'small', label = 'User avatar', src, shape = 'circle', className = '' }: UserAvatarProps) {
  return (
    <span className={`user-avatar user-avatar--${size}${shape === 'square' ? ' user-avatar--square' : ''}${className ? ` ${className}` : ''}`} role="img" aria-label={label}>
      <img
        src={src || DEFAULT_AVATAR_SRC}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={(event) => {
          const image = event.currentTarget;
          if (!image.src.endsWith(DEFAULT_AVATAR_SRC)) image.src = DEFAULT_AVATAR_SRC;
        }}
      />
    </span>
  );
}
