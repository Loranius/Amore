import { describe, expect, it } from 'vitest';
import {
  parseHomeArtifact,
  resolveHomeArtifact,
  withHomeArtifactSearch,
} from './homeArtifact';

describe('Home artifact selection', () => {
  it('accepts only published artifact IDs', () => {
    expect(parseHomeArtifact('crystal')).toBe('crystal');
    expect(parseHomeArtifact('tree')).toBe('tree');
    expect(parseHomeArtifact('coral')).toBeNull();
    expect(parseHomeArtifact(null)).toBeNull();
  });

  it('пара, що обрала вулкан, бачить кристал, а не порожню сцену (ADR-0280)', () => {
    // Ключ 'reef' лишився в базі, у кеші телефона й у старих посиланнях.
    expect(parseHomeArtifact('reef')).toBe('crystal');
    expect(resolveHomeArtifact('', 'reef')).toBe('crystal');
    expect(resolveHomeArtifact('?artifact=reef', 'tree')).toBe('crystal');
  });

  it('resolves explicit preview flags before query, storage and default', () => {
    expect(resolveHomeArtifact('?engine=tree-lab&artifact=crystal', 'crystal')).toBe('tree');
    expect(resolveHomeArtifact('?engine=evolution&artifact=tree', 'tree')).toBe('crystal');
    expect(resolveHomeArtifact('?artifact=crystal', 'tree')).toBe('crystal');
    expect(resolveHomeArtifact('', 'tree')).toBe('tree');
    expect(resolveHomeArtifact('', 'unknown')).toBe('crystal');
  });

  it('publishes a shareable selection and clears obsolete lab flags', () => {
    const search = withHomeArtifactSearch(
      '?engine=tree-lab&treeSource=fixture&treeLod=low&debug=1',
      'tree',
    );
    const params = new URLSearchParams(search);

    expect(params.get('artifact')).toBe('tree');
    expect(params.get('debug')).toBe('1');
    expect(params.has('engine')).toBe(false);
    expect(params.has('treeSource')).toBe(false);
    expect(params.has('treeLod')).toBe(false);
  });
});
