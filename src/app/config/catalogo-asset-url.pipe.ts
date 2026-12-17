import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'catalogoAssetUrl', standalone: true })
export class CatalogoAssetUrlPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}
