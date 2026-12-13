import { useTranslation } from 'react-i18next';
import type { ValidationReportDto } from '../../../api/types';
import { Badge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import styles from './Refactoring.module.css';
import { validationTone } from './tones';

export interface ValidationStageTestIds {
  root?: string;
  syntax?: string;
  compilation?: string;
  semantic?: string;
}

export interface ValidationStagesProps {
  report: ValidationReportDto;
  testIds?: ValidationStageTestIds;
}

/**
 * The three stages of a ValidationReportDto, each with exactly the status the backend sent
 * (Passed, Failed, NotRun or Unavailable). Nothing is derived or guessed here.
 */
export function ValidationStages({ report, testIds = {} }: ValidationStagesProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();

  const stages = [
    { key: 'syntax', label: t('analyzer:validation.syntax'), status: report.syntaxValidation, testId: testIds.syntax },
    {
      key: 'compilation',
      label: t('analyzer:validation.compilation'),
      status: report.compilationValidation,
      testId: testIds.compilation,
    },
    {
      key: 'semantic',
      label: t('analyzer:validation.semantic'),
      status: report.semanticPreconditions,
      testId: testIds.semantic,
    },
  ];

  return (
    <dl className={styles.stages} data-testid={testIds.root}>
      {stages.map((stage) => (
        <div key={stage.key} className={styles.stage}>
          <dt className={styles.stageLabel}>{stage.label}</dt>
          <dd>
            <Badge tone={validationTone(stage.status)} dot testId={stage.testId}>
              {enumLabel('validationStatus', stage.status)}
            </Badge>
          </dd>
        </div>
      ))}
    </dl>
  );
}
