import { describe, expect, it } from 'vitest';
import { getTemplateDisplayFieldIds, getTemplatePrefillFieldIds } from './collectionTemplates';

const properties = [{ id: 'name' }, { id: 'status' }];

describe('collection template fields', () => {
  it('defaults legacy templates with no selected fields to displaying every collection field', () => {
    const template = { fieldIds: [] };

    expect(getTemplateDisplayFieldIds(template, properties)).toEqual(['name', 'status']);
    expect(getTemplatePrefillFieldIds(template)).toEqual([]);
  });

  it('preserves legacy field selection for both display and prefill', () => {
    const template = { fieldIds: ['status'] };

    expect(getTemplateDisplayFieldIds(template, properties)).toEqual(['status']);
    expect(getTemplatePrefillFieldIds(template)).toEqual(['status']);
  });

  it('allows display and prefill fields to be configured independently', () => {
    const template = { displayFieldIds: ['name'], prefillFieldIds: ['status'], fieldIds: ['name'] };

    expect(getTemplateDisplayFieldIds(template, properties)).toEqual(['name']);
    expect(getTemplatePrefillFieldIds(template)).toEqual(['status']);
  });

  it('respects intentionally empty display and prefill selections', () => {
    const template = { displayFieldIds: [], prefillFieldIds: [], fieldIds: ['name', 'status'] };

    expect(getTemplateDisplayFieldIds(template, properties)).toEqual([]);
    expect(getTemplatePrefillFieldIds(template)).toEqual([]);
  });
});
