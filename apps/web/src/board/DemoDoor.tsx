import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SYNC_HTTP } from '../config';
import { Notice, noticeAction } from '../ui/Notice';

/** `/r/demo`: asks the server for today's demo room and goes there. */
export function DemoDoor() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch(`${SYNC_HTTP}/api/demo`, { signal: abort.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { roomId } = (await res.json()) as { roomId: string };
        router.replace(`/r/${roomId}`);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [router]);

  if (!failed) return <p className="p-6 font-mono text-sm">Opening the demo board…</p>;
  return (
    <Notice title="The demo is not available" body="The sync server did not answer.">
      <button type="button" className={noticeAction} onClick={() => window.location.reload()}>
        Try again
      </button>
    </Notice>
  );
}
