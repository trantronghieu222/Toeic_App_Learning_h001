export function safeReadingLink(input: string | null | undefined) {
  if (
    !input ||
    !/^https?:\/\//i.test(input) ||
    /[\s\\\u0000-\u001f\u007f]/u.test(input)
  )
    return null;
  try {
    const url = new URL(input);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
