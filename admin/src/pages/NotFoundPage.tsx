import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button, Card } from '../components/ui';

export function NotFoundPage() {
  return (
    <Card className="mx-auto max-w-lg px-6 py-12 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-brand-600 dark:text-brand-300">404</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Page not found</h1>
      <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
        The page you are looking for doesn't exist or may have moved. Pick a section from the sidebar to continue.
      </p>
      <div className="mt-6 flex justify-center">
        <Link to="/">
          <Button icon={ArrowLeft}>Back to dashboard</Button>
        </Link>
      </div>
    </Card>
  );
}
