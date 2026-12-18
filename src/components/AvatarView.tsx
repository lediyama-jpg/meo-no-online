import React from 'react';
import { DEFAULT_AVATAR } from '../config/cardAssets';

export function isImageAvatar(avatar?: string | null): boolean {
  if (!avatar) return false;
  return (
    avatar.startsWith('/') ||
    avatar.startsWith('http://') ||
    avatar.startsWith('https://') ||
    avatar.startsWith('data:image/')
  );
}

interface AvatarViewProps {
  avatar?: string | null;
  alt?: string;
  className?: string;
  emojiClassName?: string;
}

export const AvatarView: React.FC<AvatarViewProps> = ({
  avatar,
  alt = 'Avatar',
  className = 'w-full h-full object-contain',
  emojiClassName = 'leading-none select-none',
}) => {
  const value = avatar || DEFAULT_AVATAR;
  if (isImageAvatar(value)) {
    return (
      <img
        src={value}
        alt={alt}
        draggable={false}
        className={className}
      />
    );
  }
  return <span className={emojiClassName}>{value}</span>;
};
