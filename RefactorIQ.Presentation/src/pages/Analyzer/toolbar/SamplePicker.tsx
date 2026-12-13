import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getSamples } from '../../../api/catalog';
import type { CodeSampleDto } from '../../../api/types';
import { testIds } from '../../../app/testIds';
import { Select, useToast } from '../../../components/ui';
import { useAsync } from '../../../hooks/useAsync';
import styles from './Toolbar.module.css';

export interface SamplePickerProps {
  languageId: string;
  onPick: (sample: CodeSampleDto) => void;
}

/**
 * "Load sample" menu, fed by GET /api/languages/{id}/samples. The select always shows its
 * placeholder: choosing an entry is an action (load that sample), not a lasting selection.
 */
export function SamplePicker({ languageId, onPick }: SamplePickerProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const load = useCallback((signal: AbortSignal) => getSamples(languageId, signal), [languageId]);
  const { data: samples, error } = useAsync(load);

  useEffect(() => {
    if (error !== undefined) {
      toast.apiError(error);
    }
  }, [error, toast]);

  let placeholder = t('analyzer:toolbar.samplePlaceholder');
  if (error !== undefined) {
    placeholder = t('analyzer:toolbar.samplesFailed');
  } else if (samples === undefined) {
    placeholder = t('states.loading');
  } else if (samples.length === 0) {
    placeholder = t('analyzer:toolbar.samplesEmpty');
  }

  const options = [
    { value: '', label: placeholder },
    // The position identifies a sample: names are display texts and need not be unique.
    ...(samples ?? []).map((sample, index) => ({ value: String(index), label: sample.name })),
  ];

  function handleChange(value: string): void {
    const sample = value === '' ? undefined : samples?.[Number(value)];
    if (sample) {
      onPick(sample);
    }
  }

  return (
    <Select
      label={t('analyzer:toolbar.sample')}
      value=""
      options={options}
      onChange={handleChange}
      disabled={samples === undefined || samples.length === 0}
      className={styles.sample}
      testId={testIds.analyzer.sampleSelect}
    />
  );
}
