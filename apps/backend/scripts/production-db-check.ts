export function assertNeonConnection(value: string | undefined): string {
  if (!value) throw new Error("DIRECT_URL is missing from .env.production.local");
  const url = new URL(value);
  if (!url.hostname.endsWith(".neon.tech") || !/^postgres(ql)?:$/.test(url.protocol)) {
    throw new Error("Refusing to inspect a non-Neon database");
  }
  return value;
}

export function fieldDifferences(id: string, pairs: Array<[string, unknown, unknown]>): string[] {
  return pairs.filter(([, expected, actual]) => expected !== actual).map(([field]) => `${id}.${field}`);
}
