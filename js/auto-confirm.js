/** オンライン戦は手動確認、オフライン戦は1秒で自動確認から始める。 */
export function autoConfirmDefault(mode) {
  return mode !== 'host' && mode !== 'guest';
}

export function autoConfirmButtonLabel(on) {
  return on ? '自動確認：オン' : '自動確認：オフ';
}

export const AUTO_CONFIRM_MS = 1000;
