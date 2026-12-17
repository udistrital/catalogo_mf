import { environment } from './environment.development';

describe('environment.development', () => {
  it('conserva el TOKEN institucional sin habilitar flujo implícito para el chat', () => {
    expect(environment.autenticacion).toBeTrue();
    expect(environment.TOKEN.RESPONSE_TYPE).toBe('id_token token');
  });

  it('conserva la URL base configurada sin asumir que Flask es WSO2 APIM', () => {
    expect(environment.CHAT_API_BASE_URL).toMatch(/^https?:\/\//);
  });
});
