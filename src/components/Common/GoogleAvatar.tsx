import React, { useState, useEffect } from 'react';
import { Bot } from 'lucide-react';

interface GoogleAvatarProps {
  picture?: string;
  id?: string;
  email?: string;
  sizeClassName?: string;
  iconSizeClassName?: string;
}

const GOOGLE_COLORS = [
  '#1a73e8',
  '#ea4335',
  '#fbbc04',
  '#34a853',
  '#9334e6',
  '#0288d1',
  '#e91e63'
];

export const GoogleAvatar: React.FC<GoogleAvatarProps> = ({
  picture,
  id = 'worker',
  email = '',
  sizeClassName = 'w-8 h-8 rounded-full',
  iconSizeClassName = 'w-4 h-4'
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [picture]);

  const cleanEmail = email && email !== '-' ? email.trim() : '';
  const initial = (cleanEmail || id || 'A').charAt(0).toUpperCase();

  const colorIndex = Math.abs(
    (id + cleanEmail).split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
  ) % GOOGLE_COLORS.length;

  const bgColor = GOOGLE_COLORS[colorIndex];

  if (picture && !imgError) {
    return (
      <div className={`${sizeClassName} overflow-hidden shrink-0 border border-blue-500/40 shadow-sm bg-[#1e2029]`}>
        <img
          key={picture}
          src={picture}
          alt={id}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  if (cleanEmail) {
    return (
      <div
        className={`${sizeClassName} flex items-center justify-center shrink-0 text-white font-bold font-sans text-xs shadow-sm ring-1 ring-white/15 select-none`}
        style={{ backgroundColor: bgColor }}
        title={cleanEmail}
      >
        <span>{initial}</span>
      </div>
    );
  }

  return (
    <div className={`${sizeClassName} bg-[#1d1f2d] text-blue-400 border border-[#2b2e42] flex items-center justify-center shrink-0`}>
      <Bot className={iconSizeClassName} />
    </div>
  );
};
