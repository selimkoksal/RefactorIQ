/*
 * Client-side checks for the sign-in and registration forms. They mirror the data annotations on
 * RegisterRequest / LoginRequest in RefactorIQ.Common/Dtos/AuthDtos.cs, so the user sees a
 * translated message before a request is sent. The API validates again — this is convenience only.
 */

export const USER_NAME_MIN_LENGTH = 3;
export const USER_NAME_MAX_LENGTH = 50;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;

const USER_NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

/** A failed check: a key in the `auth` namespace plus the numbers its text interpolates. */
export interface ValidationIssue {
  key: string;
  values?: Record<string, number>;
}

export type FieldIssues<F extends string> = Partial<Record<F, ValidationIssue>>;

export const LOGIN_FIELDS = ['userNameOrEmail', 'password'] as const;
export type LoginField = (typeof LOGIN_FIELDS)[number];
export type LoginValues = Record<LoginField, string>;

export const REGISTER_FIELDS = ['userName', 'email', 'password', 'confirmPassword'] as const;
export type RegisterField = (typeof REGISTER_FIELDS)[number];
export type RegisterValues = Record<RegisterField, string>;

function issue(name: string, values?: Record<string, number>): ValidationIssue {
  return { key: `auth:validation.${name}`, values };
}

/** Same rule as .NET's [EmailAddress]: exactly one '@' that is neither the first nor the last character. */
function isEmailAddress(value: string): boolean {
  const at = value.indexOf('@');
  return at > 0 && at === value.lastIndexOf('@') && at < value.length - 1 && !/\s/.test(value);
}

function checkUserName(value: string): ValidationIssue | undefined {
  const userName = value.trim();
  if (userName === '') {
    return issue('userNameRequired');
  }
  if (userName.length < USER_NAME_MIN_LENGTH || userName.length > USER_NAME_MAX_LENGTH) {
    return issue('userNameLength', { min: USER_NAME_MIN_LENGTH, max: USER_NAME_MAX_LENGTH });
  }
  return USER_NAME_PATTERN.test(userName) ? undefined : issue('userNamePattern');
}

function checkEmail(value: string): ValidationIssue | undefined {
  const email = value.trim();
  if (email === '') {
    return issue('emailRequired');
  }
  if (email.length > EMAIL_MAX_LENGTH) {
    return issue('emailTooLong', { max: EMAIL_MAX_LENGTH });
  }
  return isEmailAddress(email) ? undefined : issue('emailInvalid');
}

function checkNewPassword(value: string): ValidationIssue | undefined {
  // [Required] rejects a value made only of white space, so the same applies here.
  if (value.trim() === '') {
    return issue('newPasswordRequired');
  }
  if (value.length < PASSWORD_MIN_LENGTH) {
    return issue('passwordTooShort', { min: PASSWORD_MIN_LENGTH });
  }
  return value.length > PASSWORD_MAX_LENGTH ? issue('passwordTooLong', { max: PASSWORD_MAX_LENGTH }) : undefined;
}

function checkConfirmation(password: string, confirmation: string): ValidationIssue | undefined {
  if (confirmation === '') {
    return issue('confirmPasswordRequired');
  }
  return confirmation === password ? undefined : issue('passwordMismatch');
}

/** Drops the fields that passed, so "no keys" means "valid". */
function compact<F extends string>(issues: Record<F, ValidationIssue | undefined>): FieldIssues<F> {
  const failed: FieldIssues<F> = {};
  for (const field of Object.keys(issues) as F[]) {
    const found = issues[field];
    if (found) {
      failed[field] = found;
    }
  }
  return failed;
}

export function validateLogin(values: LoginValues): FieldIssues<LoginField> {
  const identifier = values.userNameOrEmail.trim();
  return compact<LoginField>({
    userNameOrEmail:
      identifier === ''
        ? issue('userNameOrEmailRequired')
        : identifier.length > EMAIL_MAX_LENGTH
          ? issue('valueTooLong', { max: EMAIL_MAX_LENGTH })
          : undefined,
    password:
      values.password.trim() === ''
        ? issue('passwordRequired')
        : values.password.length > PASSWORD_MAX_LENGTH
          ? issue('passwordTooLong', { max: PASSWORD_MAX_LENGTH })
          : undefined,
  });
}

export function validateRegister(values: RegisterValues): FieldIssues<RegisterField> {
  return compact<RegisterField>({
    userName: checkUserName(values.userName),
    email: checkEmail(values.email),
    password: checkNewPassword(values.password),
    confirmPassword: checkConfirmation(values.password, values.confirmPassword),
  });
}

/** The first field (in form order) that failed, so the page can move the focus there. */
export function firstInvalidField<F extends string>(issues: FieldIssues<F>, fields: readonly F[]): F | undefined {
  return fields.find((field) => issues[field] !== undefined);
}
