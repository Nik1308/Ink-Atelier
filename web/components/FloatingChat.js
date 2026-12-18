'use client';
import { usePathname } from 'next/navigation';
import ChatWidget from './ChatWidget';

/** The floating chat everywhere except the Book page, which has the chat built in. */
export default function FloatingChat() {
  return usePathname() === '/book' ? null : <ChatWidget />;
}
