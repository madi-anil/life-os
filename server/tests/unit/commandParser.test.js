import { describe, expect, it } from 'vitest';
import { matchTasksByQuery, parseCommand } from '../../src/services/commandParser.js';

describe('commandParser', () => {
  it('parses move command', () => {
    expect(parseCommand('move lunch to 2 PM')).toEqual({
      type: 'move',
      query: 'lunch',
      time: '14:00',
    });
    expect(parseCommand('Move team sync to 9:30am')).toEqual({
      type: 'move',
      query: 'team sync',
      time: '09:30',
    });
  });

  it('parses add command', () => {
    expect(parseCommand('add gym at 6 PM')).toEqual({
      type: 'add',
      title: 'gym',
      time: '18:00',
    });
    expect(parseCommand('add dinner at 20:15')).toEqual({
      type: 'add',
      title: 'dinner',
      time: '20:15',
    });
  });

  it('parses done command', () => {
    expect(parseCommand('done report')).toEqual({
      type: 'done',
      query: 'report',
    });
  });

  it('handles noon, midnight, and unknown commands', () => {
    expect(parseCommand('add lunch at noon')).toEqual({
      type: 'add',
      title: 'lunch',
      time: '12:00',
    });
    expect(parseCommand('move call to midnight')).toEqual({
      type: 'move',
      query: 'call',
      time: '00:00',
    });
    expect(parseCommand('summarize my week').type).toBe('unknown');
    expect(parseCommand('').type).toBe('unknown');
  });

  it('matches tasks case-insensitively and prefers exact matches', () => {
    const tasks = [
      { id: '1', title: 'Weekly report' },
      { id: '2', title: 'Quarterly report' },
      { id: '3', title: 'Report' },
    ];
    expect(matchTasksByQuery(tasks, 'report').map((t) => t.id)).toEqual(['3']);
    expect(matchTasksByQuery(tasks.slice(0, 2), 'report').map((t) => t.id)).toEqual(['1', '2']);
  });
});
