export const USER_EMAIL_DOMAIN = 'users.fixermax.app';

export function usernameToEmail(u: string): string {
  return `${u.trim().toLowerCase()}@${USER_EMAIL_DOMAIN}`;
}

export function isValidUsername(u: string): boolean {
  return /^[a-z0-9._]{3,30}$/.test(u);
}
