import { Link } from '@tanstack/react-router';
import { signedOut } from '../caseCache';
import { tr } from '../lang';
import { buttonClass } from '../ui/Button';

/** The way back in, under an error that says the session ended; nothing for any other error. */
export function SignInAgain({ error }: { error: unknown }) {
  if (!signedOut(error)) return null;
  return (
    <p className="mt-4">
      <Link to="/login" className={buttonClass({ variant: 'primary' })}>
        {tr('Đăng nhập lại', 'Sign in again')}
      </Link>
    </p>
  );
}
