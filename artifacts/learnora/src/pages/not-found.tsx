import { Link } from 'wouter';
import { Compass } from 'lucide-react';
import { Shell } from '@/components/kit';

export default function NotFound() {
  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <div className="card state-box">
          <Compass size={30} /><h3>Page not found</h3>
          <p>We could not find the page you were looking for.</p>
          <Link href="/" className="btn btn-primary">Go to home</Link>
        </div>
      </div>
    </Shell>
  );
}
