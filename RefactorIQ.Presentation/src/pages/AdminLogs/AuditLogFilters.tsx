import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AUDIT_ACTIONS, type AuditAction } from '../../api/types';
import { testIds } from '../../app/testIds';
import { Button, Select, TextField, type SelectOption } from '../../components/ui';
import { useLabels } from '../../i18n/useLabels';
import styles from './AdminLogs.module.css';

/** '' means "all actions". */
export type ActionFilter = AuditAction | '';

interface AuditLogFiltersProps {
  action: ActionFilter;
  userName: string;
  onActionChange: (action: ActionFilter) => void;
  onUserNameChange: (userName: string) => void;
  onClear: () => void;
}

/** Filters of the audit log: the action (from the AuditAction enum) and the user name. */
export function AuditLogFilters({ action, userName, onActionChange, onUserNameChange, onClear }: AuditLogFiltersProps) {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const hasFilter = action !== '' || userName !== '';

  const actionOptions: SelectOption<ActionFilter>[] = [
    { value: '', label: t('admin:filters.allActions') },
    ...AUDIT_ACTIONS.map((value) => ({ value, label: enumLabel('auditAction', value) })),
  ];

  return (
    <div className={styles.filters} role="group" aria-label={t('admin:filters.label')}>
      <Select
        className={styles.filterField}
        label={t('admin:table.action')}
        value={action}
        options={actionOptions}
        onChange={onActionChange}
        testId={testIds.adminLogs.actionFilter}
      />
      <TextField
        className={styles.filterField}
        type="search"
        label={t('labels.userName')}
        placeholder={t('admin:filters.userNamePlaceholder')}
        value={userName}
        onChange={onUserNameChange}
        autoComplete="off"
        spellCheck={false}
        testId={testIds.adminLogs.userNameFilter}
      />
      {hasFilter && (
        <Button variant="ghost" icon={<X />} onClick={onClear} testId={testIds.auditLogs.clearFilters}>
          {t('admin:filters.clear')}
        </Button>
      )}
    </div>
  );
}
