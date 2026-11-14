import {describeUserAgent} from './account-security.service';

describe('describeUserAgent', () => {
  it('names common browsers and systems', () => {
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'))
      .toEqual({browser: 'Chrome', system: 'Windows'});
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0'))
      .toEqual({browser: 'Edge', system: 'Windows'});
    expect(describeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1'))
      .toEqual({browser: 'Safari', system: 'iOS'});
    expect(describeUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0'))
      .toEqual({browser: 'Firefox', system: 'Linux'});
    expect(describeUserAgent('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36'))
      .toEqual({browser: 'Chrome', system: 'Android'});
  });

  it('copes with scripts and missing values', () => {
    expect(describeUserAgent('curl/8.5.0')).toEqual({browser: 'curl', system: ''});
    expect(describeUserAgent(null)).toEqual({browser: '?', system: '?'});
  });
});
