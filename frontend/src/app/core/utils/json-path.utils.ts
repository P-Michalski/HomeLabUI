export function getValueByPath(obj: any, path: string): any {
  if (!obj || !path) return null;

  // Usuwamy "$.", jeśli użytkownik napisał ścieżkę w stylu JSONPath
  let normalizedPath = path.startsWith('$.') ? path.substring(2) : path;

  const properties = normalizedPath.split('.');
  let current = obj;

  for (const prop of properties) {
    if (current == null) return null;
    current = current[prop];
  }

  return current;
}
