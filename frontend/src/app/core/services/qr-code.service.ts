import {Injectable} from '@angular/core';
import QRCodeStyling, {Options} from 'qr-code-styling';

@Injectable({
  providedIn: 'root',
})
export class QrCodeService {
  private readonly defaultOptions: Options = {
    width: 256,
    height: 256,
    type: 'canvas',
    shape: 'square',
    margin: 0,
    qrOptions: {
      typeNumber: 0,
      mode: 'Byte',
      errorCorrectionLevel: 'Q'
    },
    imageOptions: {
      saveAsBlob: true,
      hideBackgroundDots: true,
      imageSize: 0.4,
      margin: 5
    },
    dotsOptions: {
      type: 'extra-rounded',
      color: '#6a1a4c',
      roundSize: true,
      gradient: {
        type: 'linear',
        rotation: 0.40142572795869574,
        colorStops: [
          {offset: 0, color: '#6a1a4c'},
          {offset: 1, color: '#9ae52a'}
        ]
      }
    },
    backgroundOptions: {
      round: 0,
      color: '#ffffff',
    },
    cornersSquareOptions: {
      type: 'extra-rounded',
      color: '#000000',
      gradient: {
        type: 'linear',
        rotation: 0.08726646259971647,
        colorStops: [
          {offset: 0, color: '#ff0000'},
          {offset: 1, color: '#000000'}
        ]
      }
    },
    cornersDotOptions: {
      type: undefined,
      color: '#000000',
      gradient: {
        type: 'linear',
        rotation: 0,
        colorStops: [
          {offset: 0, color: '#24d600'},
          {offset: 1, color: '#000000'}
        ]
      }
    }
  }

  private qrCode = new QRCodeStyling(this.defaultOptions);

  renderQrCode(uri: string, container: HTMLElement, logoUrl?: string): void {
    container.innerHTML = '';
    this.qrCode.update({
      data: uri,
      image: logoUrl ? logoUrl : undefined,
    });
    this.qrCode.append(container);
  }
}
