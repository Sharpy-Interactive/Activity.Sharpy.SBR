import en from './locales/en.json' with { type: 'json' };
import ru from './locales/ru.json' with { type: 'json' };
import uk from './locales/uk.json' with { type: 'json' };
import be from './locales/be.json' with { type: 'json' };

/** Author configuration. SDK 0.9 activities.define accepts this object.
 * Until that SDK is published, the build resolves it using SDK 0.8's existing
 * manifest validation. The reviewed wire manifest contains no executable JS. */
export default {
  id: 'frontier-race-example',
  locales: { en, ru, uk, be },
  views: ['overview', 'contract'],
  immersiveViews: ['contract'],
  availability: { kind: 'permanent' },
  network: { images: [], media: [], http: [] },
  scopes: [
    'activity:launch:account',
    'achievements:definitions:read:activity',
    'achievements:definitions:create:activity',
    'achievements:progress:read:self',
    'achievements:progress:write:self',
    'achievements:unlock',
  ],
  scopeJustifications: {
    'achievements:definitions:create:activity': 'Declare this activity’s existing race completion and exact-medal achievements as reviewed metadata.',
    'achievements:progress:write:self': 'Record the signed-in player’s own server-verified medal progression. This demo only reads its local simulation.',
    'achievements:unlock': 'Unlock only the signed-in player’s verified completed race and exact medal achievements. The isolated demo has no grant authority.',
  },
  achievements: [
    { id: 'frontier-race', progress: { kind: 'counter', target: 3 } },
    { id: 'frontier-completed', progress: { kind: 'counter', target: 1 } },
    { id: 'frontier-bronze', progress: { kind: 'counter', target: 1 } },
    { id: 'frontier-silver', progress: { kind: 'counter', target: 1 } },
    { id: 'frontier-gold', progress: { kind: 'counter', target: 1 } },
  ],
};
