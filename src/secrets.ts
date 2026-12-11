export interface SecretStore {
  getSecret(id: string): string | null;
}

export function resolveApiKey(
  value: string | undefined,
  secretStorage?: SecretStore | null
): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  if (secretStorage) {
    try {
      const secret = secretStorage.getSecret(trimmed);
      if (secret && secret.trim()) return secret.trim();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}
