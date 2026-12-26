export type AuthActionContext =
  | 'google'
  | 'email-signin'
  | 'email-signup'
  | 'reset'
  | 'verify'
  | 'link-google'
  | 'link-password';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MIN_PASSWORD_LENGTH = 8;

/** Extracts the provider error code without exposing raw SDK internals. */
export function extractAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

/** Closing or cancelling an OAuth popup is a normal user choice, not an error. */
export function isPopupDismissed(code: string): boolean {
  return code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
}

/** Client-side email format check returning calm bilingual prose or null when valid. */
export function validateAuthEmail(email: string, ru: boolean): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return ru
      ? 'Укажите адрес электронной почты, чтобы продолжить.'
      : 'Enter your email address to continue.';
  }
  if (trimmed.length > 160 || !EMAIL_PATTERN.test(trimmed)) {
    return ru
      ? 'Проверьте адрес электронной почты, например name@domain.com.'
      : 'Check your email address format, for example name@domain.com.';
  }
  return null;
}

/** Client-side password policy check for new accounts and linked passwords. */
export function validatePasswordStrength(password: string, ru: boolean): string | null {
  if (!password) {
    return ru
      ? 'Введите пароль длиной не менее восьми символов.'
      : 'Enter a password with at least eight characters.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return ru
      ? 'Пароль должен содержать не менее восьми символов.'
      : 'Use at least eight characters for your password.';
  }
  if (password.length > 128) {
    return ru
      ? 'Пароль слишком длинный. Используйте не более 128 символов.'
      : 'Password is too long. Please keep it under 128 characters.';
  }
  return null;
}

/** Context-aware human wording for authentication, recovery, verification, and linking failures. */
export function describeAuthError(
  code: string,
  ru: boolean,
  context: AuthActionContext = 'google'
): { message: string; transient: boolean } {
  switch (code) {
    case 'auth/popup-blocked':
      return {
        transient: true,
        message: ru
          ? 'Браузер заблокировал окно входа. Разрешите всплывающие окна и попробуйте снова.'
          : 'Your browser blocked the sign-in window. Allow popups and try again.',
      };

    case 'auth/network-request-failed':
      return {
        transient: true,
        message: ru
          ? 'Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте ещё раз.'
          : 'Could not reach the sign-in service. Check your connection and try again.',
      };

    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return {
        transient: true,
        message: ru
          ? 'Неверный адрес почты или пароль. Проверьте данные, сбросьте пароль или войдите через Google.'
          : 'Email or password did not match. Check your details, reset your password, or continue with Google.',
      };

    case 'auth/email-already-in-use':
      return {
        transient: false,
        message: ru
          ? 'Аккаунт с этой почтой уже существует. Переключитесь на вкладку входа или восстановите пароль.'
          : 'An account with this email already exists. Switch to sign in or reset your password.',
      };

    case 'auth/weak-password':
      return {
        transient: false,
        message: ru
          ? 'Этот пароль слишком простой. Укажите комбинацию длиной не менее восьми символов.'
          : 'That password is too easy to guess. Choose a stronger password of at least eight characters.',
      };

    case 'auth/invalid-email':
    case 'auth/missing-email':
      return {
        transient: false,
        message: ru
          ? 'Проверьте правильность адреса электронной почты и повторите попытку.'
          : 'Please enter a valid email address and try again.',
      };

    case 'auth/missing-password':
      return {
        transient: false,
        message: ru
          ? 'Введите пароль для продолжения или воспользуйтесь восстановлением доступа.'
          : 'Please enter your password to continue, or use password reset.',
      };

    case 'auth/too-many-requests':
      return {
        transient: true,
        message: ru
          ? 'Слишком много попыток подряд. Подождите пару минут перед повторной отправкой или войдите через Google.'
          : 'Too many attempts in a short time. Wait a couple of minutes before trying again, or sign in with Google.',
      };

    case 'auth/user-disabled':
      return {
        transient: false,
        message: ru
          ? 'Доступ для этого аккаунта ограничен. Напишите нашей команде в WhatsApp, чтобы проверить статус профиля.'
          : 'This account is currently disabled. Message our team on WhatsApp so we can review your access.',
      };

    case 'auth/account-exists-with-different-credential':
    case 'auth/credential-already-in-use':
      if (context === 'link-google' || context === 'link-password') {
        return {
          transient: false,
          message: ru
            ? 'Этот способ входа уже привязан к другому профилю. Выйдите и войдите тем аккаунтом или напишите в WhatsApp.'
            : 'This sign-in method is already linked to another account. Sign in directly with that account or contact us on WhatsApp.',
        };
      }
      return {
        transient: false,
        message: ru
          ? 'Для этой почты уже настроен другой способ входа. Войдите через Google, затем добавьте пароль в настройках профиля.'
          : 'This email already uses another sign-in method. Continue with Google first, then add a password in your account settings.',
      };

    case 'auth/provider-already-linked':
      return {
        transient: false,
        message: ru
          ? 'Этот способ входа уже подключён к вашему профилю и готов к использованию.'
          : 'This sign-in method is already connected to your account and ready to use.',
      };

    case 'auth/requires-recent-login':
      return {
        transient: true,
        message: ru
          ? 'В целях безопасности подтвердите вход ещё раз перед изменением способов доступа к аккаунту.'
          : 'For your security, please confirm your sign-in once more before changing account access methods.',
      };

    case 'auth/operation-not-allowed':
      if (context !== 'google') {
        return {
          transient: false,
          message: ru
            ? 'Вход по паролю сейчас не активирован в настройках проекта. Используйте вход через Google или напишите в WhatsApp.'
            : 'Email and password sign-in is not enabled yet for this workspace. Continue with Google or message us on WhatsApp.',
        };
      }
      return {
        transient: false,
        message: ru
          ? 'Не удалось войти через Google. Если сайт открыт внутри другого приложения, откройте его в Chrome или Safari. Если это не поможет, напишите нам в WhatsApp.'
          : 'Google sign-in is unavailable. If you’re using an in-app browser, open the site in Chrome or Safari. Get help on WhatsApp.',
      };

    case 'auth/unauthorized-domain':
    case 'auth/internal-error':
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return {
        transient: false,
        message: ru
          ? 'Не удалось войти через Google. Если сайт открыт внутри другого приложения, откройте его в Chrome или Safari. Если это не поможет, напишите нам в WhatsApp.'
          : 'Google sign-in is unavailable. If you’re using an in-app browser, open the site in Chrome or Safari. Get help on WhatsApp.',
      };

    default:
      if (context === 'reset') {
        return {
          transient: true,
          message: ru
            ? 'Не удалось отправить письмо для сброса пароля. Проверьте адрес почты или напишите нам в WhatsApp.'
            : 'Could not send the password reset email right now. Check the address or message us on WhatsApp.',
        };
      }
      if (context === 'verify') {
        return {
          transient: true,
          message: ru
            ? 'Не удалось отправить письмо подтверждения. Подождите минуту и попробуйте снова или напишите в WhatsApp.'
            : 'Could not send the verification email right now. Wait a moment and try again, or message us on WhatsApp.',
        };
      }
      return {
        transient: true,
        message: ru
          ? 'Не удалось выполнить вход. Попробуйте ещё раз или напишите нам в WhatsApp.'
          : 'Sign-in did not work. Try again or message us on WhatsApp.',
      };
  }
}

/** Human wording for Google sign-in failures; raw provider text never reaches the screen. */
export function describeSignInError(code: string, ru: boolean): { message: string; transient: boolean } {
  if (code === 'auth/network-request-failed') {
    return {
      transient: true,
      message: ru
        ? 'Не удалось войти. Проверьте подключение к интернету и попробуйте ещё раз.'
        : 'Could not reach the sign-in service. Check your connection and try again.',
    };
  }
  if (!code || !code.startsWith('auth/')) {
    return {
      transient: true,
      message: ru
        ? 'Не удалось войти. Попробуйте ещё раз или напишите нам в WhatsApp.'
        : 'Sign-in did not work. Try again or message us on WhatsApp.',
    };
  }
  return describeAuthError(code, ru, 'google');
}
