import type { Severity } from '../../../api/types';
import { useLabels } from '../../../i18n/useLabels';
import { Badge, type BadgeTone } from './Badge';

const TONES: Record<Severity, BadgeTone> = {
  Info: 'info',
  Low: 'low',
  Medium: 'medium',
  High: 'high',
};

export interface SeverityBadgeProps {
  /** Severity as sent by the API. An unknown value is shown as-is in a neutral badge. */
  severity: Severity | string;
  testId?: string;
}

/** Translated severity label (enums:severity.*) in the severity's colour. */
export function SeverityBadge({ severity, testId }: SeverityBadgeProps) {
  const { enumLabel } = useLabels();
  const tone = (TONES as Record<string, BadgeTone | undefined>)[severity] ?? 'neutral';

  return (
    <Badge tone={tone} dot testId={testId}>
      {enumLabel('severity', severity)}
    </Badge>
  );
}
