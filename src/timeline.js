// Pure year-stepping rules for the Play button.

/** The next year, or null when `current` is already the last (Play stops). */
export function nextYear(current, first, last) {
  return current >= last ? null : current + 1;
}

/** Where Play begins: restart from the first year if already at the end. */
export function playStart(current, first, last) {
  return current >= last ? first : current;
}
