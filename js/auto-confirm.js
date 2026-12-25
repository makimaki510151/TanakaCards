/** オンライン戦は手動確認、オフライン戦は1秒で自動確認から始める。 */
export function autoConfirmDefault(mode) {
  return mode !== 'host' && mode !== 'guest';
}

export const AUTO_CONFIRM_MS = 1000;
