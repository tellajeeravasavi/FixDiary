const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi;
const OBJECT_ID_PATTERN = /\b[0-9a-f]{24}\b/gi;
const WINDOWS_PATH_PATTERN = /\b[A-Z]:\\[^\s()[\]{}"'`,;]+/gi;
const UNIX_PATH_PATTERN = /(?:^|\s)(\/(?:[^/\s()[\]{}"'`,;]+\/)*[^/\s()[\]{}"'`,;]*)/g;
const TIMESTAMP_PATTERN = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b|\b\d{1,2}:\d{2}:\d{2}(?:\.\d+)?\b/gi;

export function createFingerprint(errorMessage) {
  return errorMessage
    .replace(WINDOWS_PATH_PATTERN, "<path>")
    .replace(UNIX_PATH_PATTERN, (_match, path) => ` <path>${path.match(/:\d+(?::\d+)?$/)?.[0] ?? ""}`)
    .replace(TIMESTAMP_PATTERN, "<time>")
    .replace(/\b(?:line\s*)\d+\b/gi, "line <line>")
    .replace(/:\d+(?::\d+)?\b/g, ":<line>")
    .replace(/\b(?:port\s*[:=]?\s*)\d{1,5}\b/gi, "port <port>")
    .replace(/\b(id|user|request|trace|session)[-_ ]?id\s*[:=]\s*[\w-]+/gi, (_match, key) => `${key}id=<id>`)
    .replace(/\b(id|user|request|trace|session)\s*[:=]\s*[\w-]+/gi, (_match, key) => `${key}=<id>`)
    .replace(UUID_PATTERN, "<id>")
    .replace(OBJECT_ID_PATTERN, "<id>")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
