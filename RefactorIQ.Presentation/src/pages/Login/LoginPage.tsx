import { LogIn } from 'lucide-react';
import { useId, useState, type SubmitEventHandler } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { isAbortError } from '../../api/http';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { useAuth } from '../../auth/AuthContext';
import { Button, TextField } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useLabels } from '../../i18n/useLabels';
import { AuthCard } from './AuthCard';
import styles from './AuthForm.module.css';
import { FormAlert } from './FormAlert';
import { PasswordField } from './PasswordField';
import { useServerErrors } from './useServerErrors';
import { firstInvalidField, LOGIN_FIELDS, validateLogin, type LoginField, type LoginValues } from './validation';

const EMPTY_VALUES: LoginValues = { userNameOrEmail: '', password: '' };

/** Route: /login (public). GuestRoute redirects as soon as the session exists, so this page never navigates. */
export default function LoginPage() {
  const { t } = useTranslation();
  const { errorMessage } = useLabels();
  const { login } = useAuth();
  const formId = useId();
  const [values, setValues] = useState<LoginValues>(EMPTY_VALUES);
  // Messages appear after the first submit attempt and then follow the input as the user corrects it.
  const [attempted, setAttempted] = useState(false);
  const server = useServerErrors<LoginField>(LOGIN_FIELDS);
  const signIn = useAction(login);

  const issues = attempted ? validateLogin(values) : {};
  const fieldId = (field: LoginField) => `${formId}-${field}`;

  function fieldError(field: LoginField): string | undefined {
    const issue = issues[field];
    return issue ? t(issue.key, issue.values ?? {}) : server.fieldMessage(field);
  }

  function change(field: LoginField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    server.markEdited(field);
  }

  async function submit() {
    try {
      await signIn.run({ userNameOrEmail: values.userNameOrEmail.trim(), password: values.password });
    } catch (error) {
      if (!isAbortError(error)) {
        server.report(error);
      }
    }
  }

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    setAttempted(true);
    server.clear();
    const invalid = firstInvalidField(validateLogin(values), LOGIN_FIELDS);
    if (invalid) {
      document.getElementById(fieldId(invalid))?.focus();
      return;
    }
    void submit();
  };

  return (
    <AuthCard
      title={t('pages.login')}
      description={t('auth:login.description')}
      testId={testIds.pages.login}
      footer={
        <>
          {t('auth:login.noAccount')}{' '}
          <Link to={paths.register} data-testid={testIds.login.registerLink}>
            {t('auth:login.registerLink')}
          </Link>
        </>
      }
    >
      <form
        className={styles.form}
        noValidate
        aria-label={t('pages.login')}
        aria-busy={signIn.isRunning || undefined}
        onSubmit={handleSubmit}
        data-testid={testIds.login.form}
      >
        {server.error !== null && (
          <FormAlert message={errorMessage(server.error)} details={server.otherMessages} testId={testIds.login.error} />
        )}
        <TextField
          id={fieldId('userNameOrEmail')}
          label={t('auth:login.userNameOrEmail')}
          value={values.userNameOrEmail}
          onChange={(value) => change('userNameOrEmail', value)}
          error={fieldError('userNameOrEmail')}
          required
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          testId={testIds.login.userNameOrEmail}
        />
        <PasswordField
          id={fieldId('password')}
          label={t('auth:fields.password')}
          value={values.password}
          onChange={(value) => change('password', value)}
          error={fieldError('password')}
          autoComplete="current-password"
          testId={testIds.login.password}
          toggleTestId={testIds.authForms.loginPasswordToggle}
        />
        <Button
          type="submit"
          variant="primary"
          fullWidth
          className={styles.submit}
          icon={<LogIn />}
          loading={signIn.isRunning}
          testId={testIds.login.submit}
        >
          {t('pages.login')}
        </Button>
      </form>
    </AuthCard>
  );
}
