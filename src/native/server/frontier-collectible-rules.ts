export const FRONTIER_EVENT_KEY = 'steel_ball_run';
export const FRONTIER_EVENT_TITLE = 'Steel Ball Run';
export const FRONTIER_EVENT_DESCRIPTION = 'Гонка за девятью частями реликвии.';
export const FRONTIER_REWARDS = [
  ['frontier_completed', 'Steel Ball Run', 'Завершить забег и собрать все девять частей.'],
  ['frontier_bronze', 'Бронзовый призёр', 'Получить бронзовую медаль Steel Ball Run.'],
  ['frontier_silver', 'Серебряный призёр', 'Получить серебряную медаль Steel Ball Run.'],
  ['frontier_gold', 'Золотой призёр', 'Получить золотую медаль Steel Ball Run.'],
] as const;
export const FRONTIER_RELICS = [
  ['heart', 'Сердце'], ['left_arm', 'Левая рука'], ['right_arm', 'Правая рука'],
  ['eyes', 'Глаза'], ['ears', 'Уши'], ['spine', 'Позвоночник'],
  ['ribcage', 'Грудная клетка'], ['legs', 'Ноги'], ['head', 'Голова'],
] as const;
export function frontierRelicKey(part:string):string|null {
  return FRONTIER_RELICS.some(([key])=>key===part)?'frontier_relic_'+part:null;
}
export function frontierCompletionKeys(medal:string):string[] {
  const keys=['frontier_completed'];
  if(['bronze','silver','gold'].includes(medal))keys.push('frontier_'+medal);
  return keys;
}
