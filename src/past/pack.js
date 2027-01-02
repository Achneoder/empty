// Ein Zustand als Text und zurück, ohne dass eine Zahl sich ändert.
export const pack = (state) => JSON.stringify(state, (key, value) =>
  value instanceof Float64Array ? { floats: Array.from(value) } : value);

export const unpack = (text) => JSON.parse(text, (key, value) =>
  Array.isArray(value?.floats) ? Float64Array.from(value.floats) : value);
