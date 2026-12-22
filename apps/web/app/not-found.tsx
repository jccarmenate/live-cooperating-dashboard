import type { Metadata } from 'next';
import { Notice, noticeAction } from '@/ui/Notice';

export const metadata: Metadata = { title: 'Not found · Relay' };

export default function NotFound() {
  return (
    <Notice
      title="Nothing here"
      body="This page does not exist. Boards open from their share link."
    >
      <a href="/" className={noticeAction}>
        Back home
      </a>
    </Notice>
  );
}
