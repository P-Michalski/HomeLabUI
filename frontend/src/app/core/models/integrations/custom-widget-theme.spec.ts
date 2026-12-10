import {followsAppTheme, themedAccent, themedBackground, themedBorder, themedElementStyle, themedSettings, themedText} from './custom-widget-theme';
import {CustomWidgetSettings, DEFAULT_CONTAINER_STYLE} from './custom-widget.model';

describe('custom widget theme colours', () => {
  it('turns white and grey backgrounds into the theme card and keeps coloured fills', () => {
    expect(themedBackground('#ffffff')).toBe('var(--p-content-background)');
    expect(themedBackground('#0f172a')).toBe('var(--p-content-background)');
    expect(themedBackground('#2563eb')).toBe('#2563eb');
    expect(themedBackground('transparent')).toBe('transparent');
    expect(themedBackground(undefined)).toBeUndefined();
  });

  it('blends pale tints into the card through the design mix variable', () => {
    expect(themedBackground('#eff6ff')).toBe('color-mix(in srgb, #eff6ff var(--hl-design-bg-mix), var(--p-content-background))');
  });

  it('maps grey text and borders to the theme and blends dark coloured text', () => {
    expect(themedText('#1e293b')).toBe('var(--p-text-color)');
    expect(themedText('#64748b')).toBe('var(--p-text-muted-color)');
    expect(themedText(undefined)).toBe('var(--p-text-color)');
    expect(themedText('#1e3a8a')).toContain('color-mix');
    expect(themedText('#e11d48')).toBe('color-mix(in srgb, #e11d48 var(--hl-design-hue-mix), var(--p-text-color))');
    expect(themedText('#7dd3fc')).toBe('#7dd3fc');
    expect(themedBorder('#e2e8f0')).toBe('var(--p-content-border-color)');
    expect(themedBorder('#1d4ed8')).toBe('#1d4ed8');
    expect(themedAccent('#cbd5e1')).toBe('var(--p-content-border-color)');
    expect(themedAccent('#10b981')).toBe('#10b981');
  });

  it('keeps the text of a filled button as designed', () => {
    const button = themedElementStyle({backgroundColor: '#2563eb', textColor: '#ffffff', borderColor: '#1d4ed8'});
    expect(button.textColor).toBe('#ffffff');
    const card = themedElementStyle({backgroundColor: '#ffffff', textColor: '#1e293b'});
    expect(card.textColor).toBe('var(--p-text-color)');
  });

  it('follows the theme unless the widget turned it off, including widgets saved before the option', () => {
    const settings: CustomWidgetSettings = {
      microGrid: {columns: 2, rows: 2}, containerStyle: {...DEFAULT_CONTAINER_STYLE, backgroundGradient: 'linear-gradient(#fff, #eee)'},
      elements: [{id: 'a', type: 'TEXT', position: {x: 0, y: 0, w: 1, h: 1}, props: {}, style: {textColor: '#1e293b'}}]
    };
    expect(followsAppTheme(settings)).toBe(true);
    const themed = themedSettings(settings);
    expect(themed.containerStyle!.backgroundColor).toBe('var(--p-content-background)');
    expect(themed.containerStyle!.backgroundGradient).toBe('');
    expect(themed.elements[0].style.textColor).toBe('var(--p-text-color)');
    expect(themedSettings({...settings, followAppTheme: false})).toEqual({...settings, followAppTheme: false});
  });
});
