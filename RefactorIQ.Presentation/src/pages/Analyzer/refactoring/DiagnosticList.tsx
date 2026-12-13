import { useTranslation } from 'react-i18next';
import type { SourceDiagnosticDto } from '../../../api/types';
import { Badge } from '../../../components/ui';
import { useLabels } from '../../../i18n/useLabels';
import styles from './Refactoring.module.css';
import { diagnosticTone } from './tones';

export interface DiagnosticListProps {
  diagnostics: ReadonlyArray<SourceDiagnosticDto>;
  /** Accessible name of the list. */
  label: string;
  /** When given, each diagnostic is a button that jumps to its position in the editor. */
  onSelect?: (diagnostic: SourceDiagnosticDto) => void;
  testId?: string;
  itemTestId?: (index: number) => string;
}

/** Compiler diagnostics as the backend reported them: level, code, message and line:column. */
export function DiagnosticList({ diagnostics, label, onSelect, testId, itemTestId }: DiagnosticListProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();

  return (
    <ul className={styles.diagnostics} aria-label={label} data-testid={testId}>
      {diagnostics.map((diagnostic, index) => {
        const position = `${diagnostic.line}:${diagnostic.column}`;
        const content = (
          <>
            <Badge tone={diagnosticTone(diagnostic.level)}>{enumLabel('diagnosticLevel', diagnostic.level)}</Badge>
            <code className={styles.diagnosticCode}>{diagnostic.code}</code>
            <span className={styles.diagnosticMessage}>{diagnostic.message}</span>
            <span className={styles.position} aria-hidden="true">
              {position}
            </span>
            <span className="sr-only">
              {t('analyzer:position.label', { line: diagnostic.line, column: diagnostic.column })}
            </span>
          </>
        );
        return (
          // Diagnostics have no id; the list is replaced as a whole, so the index is a stable key.
          <li key={index}>
            {onSelect ? (
              <button
                type="button"
                className={styles.diagnosticRow}
                title={t('analyzer:position.goTo', { position })}
                onClick={() => onSelect(diagnostic)}
                data-testid={itemTestId?.(index)}
              >
                {content}
              </button>
            ) : (
              <div className={styles.diagnosticRow} data-testid={itemTestId?.(index)}>
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
