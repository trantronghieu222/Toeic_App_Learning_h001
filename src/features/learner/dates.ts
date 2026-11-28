export function displayTimeZone(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('vi-VN', { timeZone }).resolvedOptions()
      .timeZone;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    // PostgreSQL and ICU may recognize different timezone aliases.
    return 'UTC';
  }
}

export function displayDate(value: string, timeZone = 'UTC') {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeZone: value.length === 10 ? 'UTC' : displayTimeZone(timeZone),
  }).format(new Date(value));
}
