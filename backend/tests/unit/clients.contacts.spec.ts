import { toClientResponseDto } from '../../src/modules/clients/clients.dto';

it('exposes only the selected primary contact fields, including a real email when the client email is blank', () => {
  const client = toClientResponseDto({ id: 'client-1', primaryEmail: '', contacts: [{
    contactName: 'QA Owner', email: 'owner@example.invalid', mobilePhone: '4165550100', internalNotes: 'Do not expose',
  }] } as any);
  expect(client.primaryEmail).toBe('');
  expect(client.contacts).toEqual([{ contactName: 'QA Owner', email: 'owner@example.invalid', mobilePhone: '4165550100' }]);
});

it('returns an empty contact list when no primary contact exists', () => {
  expect(toClientResponseDto({ id: 'client-1' } as any).contacts).toEqual([]);
});
