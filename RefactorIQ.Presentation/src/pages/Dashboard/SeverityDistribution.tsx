import { useTranslation } from 'react-i18next';
import { SEVERITIES, type CountByKeyDto, type Severity } from '../../api/types';
import { testIds } from '../../app/testIds';
import { useLabels } from '../../i18n/useLabels';
import type { BarListItem, BarTone } from './BarList';
import { DistributionCard } from './DistributionCard';

const SEVERITY_TONES: Record<Severity, BarTone> = {
  Info: 'info',
  Low: 'low',
  Medium: 'medium',
  High: 'high',
};

/** Most severe first, so the eye lands on what matters. */
const SEVERITY_ORDER: ReadonlyArray<Severity> = [...SEVERITIES].reverse();

function isSeverity(key: string): key is Severity {
  return (SEVERITIES as ReadonlyArray<string>).includes(key);
}

export interface SeverityDistributionProps {
  distribution: ReadonlyArray<CountByKeyDto>;
}

/** Findings per severity. A severity the API did not list has no findings and is shown as 0. */
export function SeverityDistribution({ distribution }: SeverityDistributionProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const counts = new Map(distribution.map((entry) => [entry.key, entry.count]));

  const known: BarListItem[] = SEVERITY_ORDER.map((severity) => ({
    key: severity,
    label: enumLabel('severity', severity),
    count: counts.get(severity) ?? 0,
    tone: SEVERITY_TONES[severity],
    testId: testIds.dashboard.severityItem(severity),
  }));
  // A severity this client does not know yet is still shown, with the backend's own name.
  const unknown: BarListItem[] = distribution
    .filter((entry) => !isSeverity(entry.key))
    .map((entry) => ({
      key: entry.key,
      label: enumLabel('severity', entry.key),
      count: entry.count,
      tone: 'neutral',
      testId: testIds.dashboard.severityItem(entry.key),
    }));

  return (
    <DistributionCard
      title={t('dashboard:severity.title')}
      items={[...known, ...unknown]}
      emptyText={t('dashboard:distribution.empty')}
      testId={testIds.dashboard.severityDistribution}
      emptyTestId={testIds.dashboard.severityEmpty}
    />
  );
}
