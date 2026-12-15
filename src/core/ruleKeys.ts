export function entityRuleKey(unitName: string, kind: 'passive' | 'ability', ruleName: string) {
  return `${unitName}::${kind}::${ruleName}`;
}
