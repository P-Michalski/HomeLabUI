/**
 * Shapes of the interface, independent of colour. Each style sets PrimeNG's corner tokens here; the Tailwind
 * corners (`rounded-*`) and the extras (hard shadows, frosted glass…) come from styles.scss, keyed by the
 * `data-ui-style` attribute on <html>.
 */
export type UiStyleId = 'smooth' | 'soft' | 'rounded' | 'sharp' | 'brutal' | 'glass' | 'flat' | 'outline';

export interface UiStyle {
  id: UiStyleId;
  icon: string;
  /** PrimeNG's border radius primitives; undefined keeps the preset's own. */
  radius?: { none: string; xs: string; sm: string; md: string; lg: string; xl: string };
}

const SQUARE = {none: '0', xs: '0', sm: '0', md: '0', lg: '0', xl: '0'};

export const UI_STYLES: UiStyle[] = [
  {id: 'smooth', icon: 'pi pi-circle'},
  {id: 'soft', icon: 'pi pi-cloud', radius: {none: '0', xs: '4px', sm: '6px', md: '10px', lg: '14px', xl: '20px'}},
  {id: 'rounded', icon: 'pi pi-circle-fill', radius: {none: '0', xs: '8px', sm: '12px', md: '1.4rem', lg: '1.5rem', xl: '1.75rem'}},
  {id: 'sharp', icon: 'pi pi-stop', radius: SQUARE},
  {id: 'brutal', icon: 'pi pi-bolt', radius: SQUARE},
  {id: 'glass', icon: 'pi pi-sparkles', radius: {none: '0', xs: '6px', sm: '8px', md: '12px', lg: '16px', xl: '22px'}},
  {id: 'flat', icon: 'pi pi-minus', radius: {none: '0', xs: '2px', sm: '3px', md: '4px', lg: '4px', xl: '6px'}},
  {id: 'outline', icon: 'pi pi-clone', radius: {none: '0', xs: '3px', sm: '4px', md: '6px', lg: '8px', xl: '10px'}}
];

export function findUiStyle(id: string | undefined): UiStyle {
  return UI_STYLES.find(style => style.id === id) ?? UI_STYLES[0];
}
