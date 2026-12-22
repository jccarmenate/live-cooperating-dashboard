import type { Metadata } from 'next';
import { BoardLoader } from '@/board/BoardLoader';

// A board is private to whoever has its link.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <BoardLoader roomId={roomId} />;
}
