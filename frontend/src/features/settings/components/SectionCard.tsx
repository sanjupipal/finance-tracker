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
      <div className="flex-between" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 16.5 }}>{title}</h2>
          {subtitle ? <p className="muted" style={{ marginTop: 3 }}>{subtitle}</p> : null}
        </div>
        {right ? <div className="inline-actions">{right}</div> : null}
      </div>
      {children}
    </Card>
  );
}
