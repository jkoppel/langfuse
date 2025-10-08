/**
 * Centralized module for auth-related localStorage and sessionStorage operations.
 * Manages:
 * - Last used login methods per email (localStorage)
 * - Pending auth provider for OAuth flows (sessionStorage)
 */

export interface LastUsedLogin {
  email: string;
  provider: string;
  timestamp: number;
}

// Storage keys
const LAST_USED_STORAGE_KEY = "langfuse_last_used_logins";
const PENDING_PROVIDER_KEY = "langfuse_pending_auth_provider";

// Configuration
const MAX_ENTRIES = 3;
const EXPIRATION_DAYS = 30;

/**
 * Helper to safely get JSON from storage
 */
function safeGetJson<T>(
  storage: Storage,
  key: string,
): T | undefined {
  if (typeof window === "undefined") return undefined;

  try {
    const item = storage.getItem(key);
    return item ? (JSON.parse(item) as T) : undefined;
  } catch (error) {
    console.error(`Failed to read ${key} from storage:`, error);
    return undefined;
  }
}

/**
 * Helper to safely set JSON in storage
 */
function safeSetJson(
  storage: Storage,
  key: string,
  value: unknown,
): void {
  if (typeof window === "undefined") return;

  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Failed to write ${key} to storage:`, error);
  }
}

/**
 * Helper to safely remove item from storage
 */
function safeRemove(
  storage: Storage,
  key: string,
): void {
  if (typeof window === "undefined") return;

  try {
    storage.removeItem(key);
  } catch (error) {
    console.error(`Failed to remove ${key} from storage:`, error);
  }
}

// ============================================================================
// Pending Auth Provider (sessionStorage)
// Used to track which provider was selected before OAuth redirect
// ============================================================================

/**
 * Store the provider before initiating OAuth flow.
 * Call this before signIn() to ensure the provider is tracked.
 */
export function setPendingAuthProvider(provider: string): void {
  if (typeof window === "undefined") return;

  try {
    sessionStorage.setItem(PENDING_PROVIDER_KEY, provider);
  } catch (error) {
    console.error("Failed to set pending provider:", error);
  }
}

/**
 * Get and clear the pending auth provider.
 * Used after OAuth redirect to determine which provider completed the sign-in.
 */
export function getAndClearPendingAuthProvider(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const provider = sessionStorage.getItem(PENDING_PROVIDER_KEY);
    if (provider) {
      sessionStorage.removeItem(PENDING_PROVIDER_KEY);
    }
    return provider;
  } catch (error) {
    console.error("Failed to read pending provider:", error);
    return null;
  }
}

// ============================================================================
// Last Used Logins (localStorage)
// Stores up to MAX_ENTRIES login methods with EXPIRATION_DAYS expiration
// ============================================================================

/**
 * Load last used logins from localStorage, filtering expired entries.
 */
export function loadLastUsedLogins(): LastUsedLogin[] {
  const stored = safeGetJson<LastUsedLogin[]>(
    localStorage,
    LAST_USED_STORAGE_KEY,
  );

  if (!stored) return [];

  // Filter out expired entries
  const now = Date.now();
  const valid = stored.filter(
    (login) => now - login.timestamp < EXPIRATION_DAYS * 24 * 60 * 60 * 1000,
  );

  // Update localStorage if we filtered anything
  if (valid.length !== stored.length) {
    saveLastUsedLogins(valid);
  }

  return valid;
}

/**
 * Save last used logins to localStorage.
 */
export function saveLastUsedLogins(logins: LastUsedLogin[]): void {
  safeSetJson(localStorage, LAST_USED_STORAGE_KEY, logins);
}

/**
 * Get the last used provider for a specific email.
 */
export function getLastUsedProvider(email: string): string | null {
  const logins = loadLastUsedLogins();
  const normalizedEmail = email.toLowerCase();
  const login = logins.find((l) => l.email === normalizedEmail);
  return login?.provider ?? null;
}

/**
 * Save a new login method for an email.
 * Maintains MAX_ENTRIES limit and updates timestamp.
 */
export function saveLastUsedLogin(email: string, provider: string): void {
  const logins = loadLastUsedLogins();

  const newLogin: LastUsedLogin = {
    email: email.toLowerCase(),
    provider,
    timestamp: Date.now(),
  };

  // Remove any existing entry for this email
  const filtered = logins.filter((login) => login.email !== newLogin.email);

  // Add new entry at the beginning
  const updated = [newLogin, ...filtered];

  // Keep only the most recent MAX_ENTRIES
  const trimmed = updated.slice(0, MAX_ENTRIES);

  saveLastUsedLogins(trimmed);
}

/**
 * Clear all stored last used logins.
 */
export function clearLastUsedLogins(): void {
  safeRemove(localStorage, LAST_USED_STORAGE_KEY);
}
