export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,23}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLocaleLowerCase('en-US');
}
export function usernameValidationError(value: string): string | null {
  const username = normalizeUsername(value);
  if (!username) return 'Enter a username.';
  if (username.length < 3 || username.length > 24) {
    return 'Username must contain 3–24 characters.';
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'Username must start with a letter and use only lowercase letters, numbers, or underscores.';
  }
  return null;
}
