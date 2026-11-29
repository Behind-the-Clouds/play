export type RoleNames = { active: string; passive: string };

export const roleNameLimit = 24;
export const defaultRoleNames = (): RoleNames => ({ active: '', passive: '' });

export function validateRoleNames(value: unknown): RoleNames {
  if (value === undefined) return defaultRoleNames();
  const names = value as RoleNames | null;
  if (!names || ![names.active, names.passive].every(name =>
    typeof name === 'string' && name.trim().length <= roleNameLimit && !/[\x00-\x1F\x7F]/.test(name))) {
    throw new Error(`双方称呼请填写不超过 ${roleNameLimit} 个字符的单行文字。`);
  }
  return { active: names.active.trim(), passive: names.passive.trim() };
}

export function renderRoleNames(text: string, names: RoleNames): string {
  return text.replace(/主动方|被动方/g, role => (role === '主动方' ? names.active : names.passive) || role);
}
