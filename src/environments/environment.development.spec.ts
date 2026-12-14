import { environment } from './environment.development';

describe('environment.development', () => {
  it('mantiene deshabilitado el login institucional en pruebas', () => {
    expect(environment.chatAuth.required).toBeFalse();
  });
});
