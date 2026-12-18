import { Link, type LinkProps } from 'react-router-dom';
import { useAuthorization } from '../../security/useAuthorization';

/** An in-app link that renders only when the signed-in role may open its destination. */
export function GatedLink({ to, ...props }: Omit<LinkProps, 'to'> & { to: string }) {
  const { canAccessPath } = useAuthorization();
  return canAccessPath(to) ? <Link to={to} {...props} /> : null;
}
