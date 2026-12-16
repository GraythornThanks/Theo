export type UserRole = "owner" | "member" | "friend" | "guest";

export type AuthType = "session" | "api_token";

export type SyncStatus = "idle" | "syncing" | "synced" | "offline" | "error";

export interface AccountUser {
  id: string;
  username: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiTokenRecord {
  id: string;
  name: string;
  username: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  expired?: boolean;
}

export interface SessionStatusPayload {
  ok: boolean;
  authenticated: boolean;
  needsBootstrap: boolean;
  role: UserRole;
  user?: AccountUser;
  authType?: AuthType;
  inviteToken?: string;
  friendTaboos?: string[];
}

export interface BootstrapStatusPayload {
  ok: boolean;
  needsBootstrap: boolean;
}
