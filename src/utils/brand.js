// Platform (brand) name from Admin → Platform Settings, shared by every page and component.
// BaseLayout loads it once per request: on the server it calls setPlatformName(); in the browser it
// is published as window.__PLATFORM_NAME__ before any component hydrates, so both render the same text.

export const DEFAULT_PLATFORM_NAME = 'TradeLogix';

let serverPlatformName = null;

export function setPlatformName(name) {
  serverPlatformName = name || null;
}

/** Loads the platform name from Platform Settings (for page frontmatter that runs before the layout) */
export async function loadPlatformName() {
  try {
    const { fetchPlatformSettingsApi } = await import('../services/platformSettingsService.js');
    const settings = await fetchPlatformSettingsApi();
    setPlatformName((settings?.platformName || '').trim() || DEFAULT_PLATFORM_NAME);
  } catch (e) {
    // keep the current/default name
  }
  return getPlatformName();
}

/** The current platform name, e.g. "TradeLogix" */
export function getPlatformName() {
  if (typeof window !== 'undefined' && window.__PLATFORM_NAME__) return window.__PLATFORM_NAME__;
  return serverPlatformName || DEFAULT_PLATFORM_NAME;
}

/** Replaces the built-in brand word in a string (page titles, descriptions) with the platform name */
export function brandify(text) {
  if (typeof text !== 'string') return text;
  const name = getPlatformName();
  return name === DEFAULT_PLATFORM_NAME ? text : text.replace(/TradeLogix/g, name);
}
