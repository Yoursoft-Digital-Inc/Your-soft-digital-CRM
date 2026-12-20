import { createLeadSchema, updateLeadSchema } from '../../src/modules/leads/leads.validators';

const base = { firstName: 'Ann', lastName: 'Lee', email: 'ann@example.com' };

describe('lead create rejects a follow-up date in the past', () => {
  it('rejects yesterday', () => {
    const result = createLeadSchema.safeParse({ body: { ...base, followUpDateTime: new Date(Date.now() - 86400000).toISOString() } });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(['body', 'followUpDateTime']);
  });

  it('accepts tomorrow, no date, and an empty string', () => {
    for (const followUpDateTime of [new Date(Date.now() + 86400000).toISOString(), undefined, '']) {
      const result = createLeadSchema.safeParse({ body: { ...base, followUpDateTime } });
      expect(result.success).toBe(true);
    }
  });

  it('does not block updates that re-send a stored past value', () => {
    expect(updateLeadSchema.safeParse({ body: { followUpDateTime: '2020-01-01T10:00:00.000Z' } }).success).toBe(true);
  });
});
