import { environment } from './environment.development';

describe('environment.development', () => {
  it('define solo la URL del microcliente y del servicio; OAuth pertenece al root', () => {
    expect(environment.microcliente_url).toBe('https://pruebascatalogochatbot.portaloas.udistrital.edu.co/');
    expect('TOKEN' in environment).toBeFalse();
  });

  it('configura únicamente la base WSO2, sin incluir la ruta del chat', () => {
    expect(environment.api_gestor_vectorial_conocimiento)
      .toBe('https://autenticacion.portaloas.udistrital.edu.co/apioas/gestor_vectorial_conocimiento');
  });
});
