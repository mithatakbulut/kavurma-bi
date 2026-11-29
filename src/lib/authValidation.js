/* Client-side sign-in validation shared by the React view and the Node unit
   tests. This is a demo guard that keeps malformed addresses away from the
   credential lookup; it is not a security boundary. */

export const EMAIL_ERROR = 'Geçerli bir e-posta adresi girin.';
export const PASSWORD_ERROR = 'Şifrenizi girin.';

const LOCAL_MAX = 64;
const EMAIL_MAX = 254;

const isValidDomain = (domain) => {
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  return labels.every((label) => (
    label.length > 0
    && label.length <= 63
    && !label.startsWith('-')
    && !label.endsWith('-')
    && /^[a-z0-9-]+$/i.test(label)
  ));
};

export const isValidEmail = (value) => {
  if (typeof value !== 'string') return false;
  const email = value.trim();
  if (!email || email.length > EMAIL_MAX) return false;
  if (email.includes(' ')) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (!local || local.length > LOCAL_MAX) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;

  return isValidDomain(domain);
};

/* Returns the first invalid field, or null when the input may reach the
   credential lookup. Email is checked first so an empty or malformed address
   never produces the generic failed-credentials message. */
export const validateSignInInput = (input = {}) => {
  const { email, password } = input || {};
  if (!isValidEmail(email)) return { field: 'email', message: EMAIL_ERROR };
  if (typeof password !== 'string' || password.length === 0) {
    return { field: 'password', message: PASSWORD_ERROR };
  }
  return null;
};
