/**
 * Fetch and parse JSON, throwing on non-2xx responses.
 * @param {string} url
 * @param {RequestInit} [options]
 */
export async function fetchJSON(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`Request failed: ${res.status} ${res.statusText}`);
  return res.json();
}
