import { UserPlus } from 'lucide-react';
import { useId, useState, type SubmitEventHandler } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ErrorCodes } from '../../api/errorCodes';
import { isAbortError, isApiError } from '../../api/http';
import { paths } from '../../app/paths';
import { testIds } from '../../app/testIds';
import { useAuth } from '../../auth/AuthContext';
import { Button, TextField } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useLabels } from '../../i18n/useLabels';
import { AuthCard } from '../Login/AuthCard';
import styles from '../Login/AuthForm.module.css';
import { FormAlert } from '../Login/FormAlert';
import { PasswordField } from '../Login/PasswordField';
import { useServerErrors } from '../Login/useServerErrors';
import {
  firstInvalidField,
  PASSWORD_MIN_LENGTH,
  REGISTER_FIELDS,
  USER_NAME_MAX_LENGTH,
  USER_NAME_MIN_LENGTH,
  validateRegister,
  type RegisterField,
  type RegisterValues,
} from '../Login/validation';

const EMPTY_VALUES: RegisterValues = { userName: '', email: '', password: '', confirmPassword: '' };

/** The field a 409 answer is about: the user name or the email address that is already in use. */
function conflictField(error: unknown): RegisterField | undefined {
  if (!isApiError(error)) {
    return undefined;
  }
  if (error.code === ErrorCodes.userNameTaken) {
    return 'userName';
  }
  return error.code === ErrorCodes.emailTaken ? 'email' : undefined;
}

/** Route: /register (public). A new user is signed in immediately; GuestRoute then redirects. */
export default function RegisterPage() {
  const { t } = useTranslation();
  const { errorMessage } = useLabels();
  const { register } = useAuth();
  const formId = useId();
  const [values, setValues] = useState<RegisterValues>(EMPTY_VALUES);
  // Messages appear after the first submit attempt and then follow the input as the user corrects it.
  const [attempted, setAttempted] = useState(false);
  const server = useServerErrors<RegisterField>(REGISTER_FIELDS);
  const createAccount = useAction(register);

  const issues = attempted ? validateRegister(values) : {};
  const conflict = conflictField(server.error);
  const fieldId = (field: RegisterField) => `${formId}-${field}`;

  function fieldError(field: RegisterField): string | undefined {
    const issue = issues[field];
    if (issue) {
      return t(issue.key, issue.values ?? {});
    }
    if (conflict === field && server.isCurrent(field)) {
      return t(`auth:register.conflict.${field}`);
    }
    return server.fieldMessage(field);
  }

  function change(field: RegisterField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    server.markEdited(field);
  }

  async function submit() {
    try {
      await createAccount.run({
        userName: values.userName.trim(),
        email: values.email.trim(),
        password: values.password,
      });
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }
      server.report(error);
      const taken = conflictField(error);
      if (taken) {
        document.getElementById(fieldId(taken))?.focus();
      }
    }
  }

  const handleSubmit: SubmitEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    setAttempted(true);
    server.clear();
    const invalid = firstInvalidField(validateRegister(values), REGISTER_FIELDS);
    if (invalid) {
      document.getElementById(fieldId(invalid))?.focus();
      return;
    }
    void submit();
  };

  return (
    <AuthCard
      title={t('pages.register')}
      description={t('auth:register.description')}
      testId={testIds.pages.register}
      footer={
        <>
          {t('auth:register.haveAccount')}{' '}
          <Link to={paths.login} data-testid={testIds.register.loginLink}>
            {t('auth:register.loginLink')}
          </Link>
        </>
      }
    >
      <form
        className={styles.form}
        noValidate
        aria-label={t('pages.register')}
        aria-busy={createAccount.isRunning || undefined}
        onSubmit={handleSubmit}
        data-testid={testIds.register.form}
      >
        {server.error !== null && (
          <FormAlert message={errorMessage(server.error)} details={server.otherMessages} testId={testIds.register.error} />
        )}
        <TextField
          id={fieldId('userName')}
          label={t('labels.userName')}
          value={values.userName}
          onChange={(value) => change('userName', value)}
          error={fieldError('userName')}
          hint={t('auth:register.userNameHint', { min: USER_NAME_MIN_LENGTH, max: USER_NAME_MAX_LENGTH })}
          required
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          testId={testIds.register.userName}
        />
        <TextField
          id={fieldId('email')}
          type="email"
          label={t('labels.email')}
          value={values.email}
          onChange={(value) => change('email', value)}
          error={fieldError('email')}
          required
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          testId={testIds.register.email}
        />
        <PasswordField
          id={fieldId('password')}
          label={t('auth:fields.password')}
          value={values.password}
          onChange={(value) => change('password', value)}
          error={fieldError('password')}
          hint={t('auth:register.passwordHint', { min: PASSWORD_MIN_LENGTH })}
          autoComplete="new-password"
          testId={testIds.register.password}
          toggleTestId={testIds.authForms.registerPasswordToggle}
        />
        <PasswordField
          id={fieldId('confirmPassword')}
          label={t('auth:fields.confirmPassword')}
          value={values.confirmPassword}
          onChange={(value) => change('confirmPassword', value)}
          error={fieldError('confirmPassword')}
          autoComplete="new-password"
          testId={testIds.register.confirmPassword}
          toggleTestId={testIds.authForms.registerConfirmPasswordToggle}
        />
        <Button
          type="submit"
          variant="primary"
          fullWidth
          className={styles.submit}
          icon={<UserPlus />}
          loading={createAccount.isRunning}
          testId={testIds.register.submit}
        >
          {t('pages.register')}
        </Button>
      </form>
    </AuthCard>
  );
}
