import type { ReactNode } from 'react';
import { Card } from '../../../components/common/ui';

export function SectionCard({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="flex-between settings-card-head">
        <div>
          <h2 className="settings-card-title">{title}</h2>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
        </div>
        {right ? <div className="inline-actions">{right}</div> : null}
      </div>
      {children}
    </Card>
  );
}
