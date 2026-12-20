import { environment } from './environment.development';

describe('environment.development', () => {
  it('define solo la URL del microcliente y del servicio; OAuth pertenece al root', () => {
    expect(environment.microcliente_url).toBe('https://pruebascatalogochatbot.portaloas.udistrital.edu.co/');
    expect('TOKEN' in environment).toBeFalse();
  });

  it('conserva la URL base configurada sin asumir que Flask es WSO2 APIM', () => {
    expect(environment.api_gestor_vectorial_conocimiento).toMatch(/^https?:\/\//);
  });
});
