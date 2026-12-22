'use client';

import { useEffect } from 'react';
import { Notice, noticeAction } from '@/ui/Notice';

export default function ErrorPage({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Notice title="Something broke" body="Your board is safe: it is saved as you work.">
      {/* A full reload, not a re-render: the board session starts again from the saved copy. */}
      <button type="button" className={noticeAction} onClick={() => window.location.reload()}>
        Reload
      </button>
    </Notice>
  );
}
