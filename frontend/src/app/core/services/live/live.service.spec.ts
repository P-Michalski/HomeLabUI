import {SseParser} from './live.service';

describe('SseParser', () => {
  it('reads named events and skips comments', () => {
    const parser = new SseParser();

    const messages = parser.push(':ping\n\nevent:hello\ndata:{"streamId":"a"}\n\nevent: widget\ndata: {"widgetId":"w"}\n\n');

    expect(messages).toEqual([
      {event: 'hello', data: '{"streamId":"a"}'},
      {event: 'widget', data: '{"widgetId":"w"}'},
    ]);
  });

  it('waits for the rest of an event split across chunks', () => {
    const parser = new SseParser();

    expect(parser.push('event:prob')).toEqual([]);
    expect(parser.push('lems\ndata:[1,')).toEqual([]);
    expect(parser.push('2]\r\n\r\n')).toEqual([{event: 'problems', data: '[1,2]'}]);
  });

  it('joins data lines of one event', () => {
    expect(new SseParser().push('data:a\ndata:b\n\n')).toEqual([{event: 'message', data: 'a\nb'}]);
  });
});
