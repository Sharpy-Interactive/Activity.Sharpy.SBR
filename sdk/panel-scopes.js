/** Finite third-party panel scopes, not OAuth permissions. Native panel grants are separate. */
export const PANEL_CONTEXT_SCOPES = ['profile:public:read', 'ui:theme:read', 'ui:locale:read'];
export const PUBLIC_BROKER_SCOPES = [
    'profile:connected-platforms:read', 'playlists:public:count:read',
    'achievements:showcase:count:read', 'achievements:definitions:read:all', 'achievements:progress:read:profile', 'cards:showcase:count:read',
    'blog:posts:public:count:read', 'blog:posts:public:titles:read', 'catalog:extensions:public:read',
    // Portable profile panel projections. Availability is explicitly granted by
    // the host; declaring a scope here cannot authorize an older host.
    'achievements:public:read', 'cards:showcase:read', 'sbr:leaderboard:read', 'profile:statistics:read',
];
export const SENSITIVE_BROKER_SCOPES = [
    'playlists:owner:count:read', 'blog:drafts:count:read',
    'cards:showcase:own:read', 'sbr:history:read', 'profile:statistics:own:read',
];
export const BROKER_SCOPES = [...PUBLIC_BROKER_SCOPES, ...SENSITIVE_BROKER_SCOPES];
export const PANEL_SCOPES = [...PANEL_CONTEXT_SCOPES, ...BROKER_SCOPES];
