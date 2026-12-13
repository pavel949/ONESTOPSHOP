/** Human wording for sign-in failures; the raw Firebase text never reaches the screen. */
export function describeSignInError(code: string, ru: boolean): { message: string; transient: boolean } {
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
        message: ru ? 'Не удалось войти. Проверьте подключение к интернету и попробуйте ещё раз.' : 'Could not reach the sign-in service. Check your connection and try again.',
      };
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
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
      return {
        transient: true,
        message: ru ? 'Не удалось войти. Попробуйте ещё раз или напишите нам в WhatsApp.' : 'Sign-in did not work. Try again or message us on WhatsApp.',
      };
  }
}
