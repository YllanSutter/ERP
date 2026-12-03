import { describe, expect, it } from 'vitest';
import { mergeDraftWithCurrentContext } from './modalLib';

describe('mergeDraftWithCurrentContext', () => {
  it('keeps the active group value while restoring unrelated draft edits', () => {
    expect(
      mergeDraftWithCurrentContext(
        { bundle: ['humble-december'], title: 'Nouvel objet' },
        { bundle: ['better-friends'], title: 'Jeu souhaité' },
        { bundle: ['old-bundle'], title: 'Nouvel objet' },
        { bundle: ['humble-december'] },
      ),
    ).toEqual({ bundle: ['humble-december'], title: 'Jeu souhaité' });
  });

  it('restores a manual field change when the active group value has not changed', () => {
    expect(
      mergeDraftWithCurrentContext(
        { bundle: ['humble-december'], title: 'Nouvel objet' },
        { bundle: ['better-friends'], title: 'Nouvel objet' },
        { bundle: ['humble-december'], title: 'Nouvel objet' },
        { bundle: ['humble-december'] },
      ),
    ).toEqual({ bundle: ['better-friends'], title: 'Nouvel objet' });
  });
});
