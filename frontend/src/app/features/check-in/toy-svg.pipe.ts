import {inject, Pipe, PipeTransform} from '@angular/core';
import {DomSanitizer, SafeHtml} from '@angular/platform-browser';

/** Toy drawings are constants of the app, so they may go into an <svg> as they are. */
@Pipe({name: 'toySvg', standalone: true})
export class ToySvgPipe implements PipeTransform {
  private sanitizer = inject(DomSanitizer);

  transform(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }
}
