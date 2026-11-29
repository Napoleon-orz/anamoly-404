import type { Metadata } from 'next';
import InteractiveElements from '@/components/InteractiveElements';
import Navigation from '@/components/Navigation';
import Presence from '@/components/Presence';
import RecoverySearch from '@/components/RecoverySearch';
import Spotlight from '@/components/Spotlight';

export const metadata: Metadata = {
  title: '404 · Someone is listening',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="page page--lost">
      <h1 className="page-title">
        <span aria-hidden="true">404 · </span>Nobody lives at this address
      </h1>
      <Presence />
      <InteractiveElements />
      <RecoverySearch />
      <Navigation />
      {/* Invisible until selected: the text matches the background. Decorative only. */}
      <p className="page-whisper" aria-hidden="true">
        WE CAN SEE WHAT YOU SELECT. THE WAY HOME IS ABOVE YOU.
      </p>
      <Spotlight />
    </main>
  );
}
