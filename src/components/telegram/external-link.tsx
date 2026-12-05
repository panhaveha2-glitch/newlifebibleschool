'use client';

import type {AnchorHTMLAttributes, MouseEvent} from 'react';
import {useTelegram} from '@/components/telegram/telegram-provider';

export function ExternalLinkAnchor({
  href,
  onClick,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {href: string}) {
  const {isTelegram, openExternal} = useTelegram();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (isTelegram && /^https?:\/\//i.test(href)) {
      event.preventDefault();
      openExternal(href);
    }
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={handleClick} {...props}>
      {children}
    </a>
  );
}
