import type { ReactNode } from 'react';

export const noticeAction =
  'mt-4 inline-block border-2 border-ink bg-sun px-3 py-1.5 pointer-coarse:py-2.5 font-mono text-xs uppercase';

/** The boxed message shown instead of a page: a title, one line and a way out. */
export function Notice({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div role="alert" className="max-w-sm border-[3px] border-ink bg-white p-6 shadow-hard">
        <h1 className="font-display text-lg uppercase">{title}</h1>
        <p className="mt-2 font-mono text-xs">{body}</p>
        {children}
      </div>
    </main>
  );
}
