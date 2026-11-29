import { displayTimeZone } from '@/features/learner/dates';

export function localStudyDay(timezone: string, now = new Date()) {
  const components = new Intl.DateTimeFormat('en-CA', {
    timeZone: displayTimeZone(timezone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day']
    .map((part) => components.find((value) => value.type === part)?.value)
    .join('-');
}
