import {presentPaperless} from './paperless.presenter';

const document = {id: 3, title: 'Car insurance policy 2027', correspondent: 'PZU', documentType: null, created: '2026-11-14',
  added: 1_794_700_604, pages: null, tags: [{name: 'Inbox', color: '#d97706'}, {name: 'Insurance', color: '#16a34a'}]};

describe('Paperless-ngx presenter', () => {
  it('offers to take inbox documents out of the inbox, but not recent ones', () => {
    const inbox = presentPaperless('inbox', [document]);
    const recent = presentPaperless('recent', [document]);

    expect(inbox.kind === 'rows' && inbox.rows[0].subtitle).toBe('PZU · 2026-11-14');
    expect(inbox.kind === 'rows' && inbox.rows[0].meta).toEqual(['Inbox', 'Insurance']);
    expect(inbox.kind === 'rows' && inbox.rows[0].actions?.[0].params).toEqual({id: 3});
    expect(recent.kind === 'rows' && recent.rows[0].actions).toEqual([]);
  });

  it('shows why a file could not be added', () => {
    const content = presentPaperless('tasks', [{id: 6, fileName: 'scanner-error.pdf', status: 'FAILURE', result: 'InputFileError', created: 1_794_700_602}]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.rows[0].status).toBe('bad');
      expect(content.rows[0].subtitle).toBe('InputFileError');
      expect(content.rows[0].actions?.[0].action).toBe('dismiss-task');
    }
  });
});
