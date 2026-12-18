'use strict';

// Client for the local UI daemon (`sfdata --ui` or `sfdataui`). When the generator is served
// by the daemon it is same-origin with these endpoints; when opened as a file:// document
// there is no daemon and execution is disabled.

const LEGACY_SESSION_KEY = 'sfdata.execute.session.v1';
const RESULT_MARKER = '__SFDATA_RESULT__';

// The daemon prints and opens its page URL with a per-launch access token in the fragment
// (`#token=...`); every endpoint except the page itself requires it in this header.
const SESSION_TOKEN_HEADER = 'X-SFData-Token';
const sessionToken = readSessionToken();

function readSessionToken() {
  return new URLSearchParams(location.hash.slice(1)).get('token') || '';
}

// Pasting the printed URL into a tab that already shows the page only changes the fragment,
// which does not reload it; reload so the page starts over with the new token.
window.addEventListener('hashchange', () => {
  if (readSessionToken() !== sessionToken) location.reload();
});

function daemonFetch(path, init = {}) {
  return fetch(path, {
    ...init,
    headers: { ...(init.headers || {}), [SESSION_TOKEN_HEADER]: sessionToken },
  });
}

/** True when the page is served over http(s) (i.e. potentially by the daemon). */
export function daemonPossible() {
  return location.protocol === 'http:' || location.protocol === 'https:';
}

/**
 * Pings /status. Resolves with the daemon info, `{ sessionTokenMissing: true }` when the
 * daemon rejects the page's access token, or null when unreachable.
 */
export async function checkDaemon() {
  if (!daemonPossible()) return null;
  try {
    const response = await daemonFetch('/status', { cache: 'no-store' });
    if (response.status === 401) return { sessionTokenMissing: true };
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/** Fetches the local auth environment (.env presence, sf orgs, recommended source). */
export async function fetchAuth() {
  const response = await daemonFetch('/auth', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Auth check failed (${response.status})`);
  return response.json();
}

/** Fetches any conf.yaml / scripts.js present in the daemon's folder. */
export async function fetchConfig() {
  const response = await daemonFetch('/config', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Config check failed (${response.status})`);
  return response.json();
}

/** Fetches the CSV/Excel files present in the daemon's ./input folder (name + headers). */
export async function fetchInputs() {
  const response = await daemonFetch('/inputs', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Inputs check failed (${response.status})`);
  return response.json();
}

/**
 * Persists conf.yaml (and scripts.js) to the daemon's folder without running the pipeline.
 * @param payload { yaml, script?, hasTransform }
 */
export async function saveConfig(payload) {
  const response = await daemonFetch('/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = `Save failed (${response.status})`;
    try {
      message = (await response.json()).error || message;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  return response.json();
}

/**
 * Removes the pasted credentials earlier builds kept in sessionStorage. Pasted tokens now
 * live only in page memory and are discarded when the page is closed or reloaded.
 */
export function clearLegacySession() {
  try {
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    /* ignore disabled storage */
  }
}

/**
 * Asks the daemon which data-modifying actions the run would execute and, when there are
 * any, whether the target org is production.
 * @param payload { yaml, auth, fromTask?, toTask? }
 * @returns { writeOperations: [{index,name,type,object}], domain, isProduction, verified }
 */
export async function preflightRun(payload) {
  const response = await daemonFetch('/preflight', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = `Preflight failed (${response.status})`;
    let needsToken = false;
    try {
      const error = await response.json();
      message = error.error || message;
      needsToken = Boolean(error.needsToken);
    } catch {
      /* keep default message */
    }
    const error = new Error(message);
    error.needsToken = needsToken;
    throw error;
  }
  return response.json();
}

/**
 * Starts a run and streams the daemon's output.
 * @param payload  { yaml, script?, hasTransform, auth, fromTask?, toTask?, confirmedProductionDomain? }
 * @param handlers { onLine(text), onResult({exitCode,status,outputs}) }
 * @returns the parsed result object, or throws on transport / pre-run failure.
 */
export async function runPipeline(payload, handlers = {}) {
  const response = await daemonFetch('/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  // Pre-run failures (busy, bad auth, write error) return JSON, not a stream.
  const contentType = response.headers.get('Content-Type') || '';
  if (!response.ok || contentType.includes('application/json')) {
    let message = `Run failed (${response.status})`;
    let needsToken = false;
    try {
      const error = await response.json();
      message = error.error || message;
      needsToken = Boolean(error.needsToken);
    } catch {
      /* keep default message */
    }
    const error = new Error(message);
    error.needsToken = needsToken;
    throw error;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let carry = '';
  let result = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    carry += decoder.decode(value, { stream: true });
    const lines = carry.split('\n');
    carry = lines.pop();
    for (const line of lines) {
      const parsed = handleLine(line, handlers);
      if (parsed) result = parsed;
    }
  }
  if (carry) {
    const parsed = handleLine(carry, handlers);
    if (parsed) result = parsed;
  }
  return result;
}

/** Requests the daemon terminate the in-progress run. The /run stream ends on its own. */
export async function stopPipeline() {
  const response = await daemonFetch('/stop', { method: 'POST' });
  if (!response.ok) {
    let message = `Stop failed (${response.status})`;
    try {
      message = (await response.json()).error || message;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  return response.json();
}

function handleLine(line, handlers) {
  if (line.startsWith(RESULT_MARKER)) {
    try {
      const result = JSON.parse(line.slice(RESULT_MARKER.length).trim());
      handlers.onResult?.(result);
      return result;
    } catch {
      return null;
    }
  }
  handlers.onLine?.(line);
  return null;
}
