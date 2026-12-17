import { ConfigService } from '@nestjs/config';
import {
  GeminiIntentService,
  GeminiUnavailableError,
} from './gemini-intent.service';

describe('GeminiIntentService', () => {
  const cities = [
    {
      id: 'bengaluru',
      name: 'Bengaluru',
      neighborhoods: ['Indiranagar', 'Koramangala', 'Jayanagar'],
    },
    {
      id: 'hyderabad',
      name: 'Hyderabad',
      neighborhoods: ['Jubilee Hills', 'Banjara Hills'],
    },
  ];

  const createService = (configValues: Record<string, string>) => {
    const configService = {
      get: jest.fn((key: string, defaultVal?: string) => configValues[key] ?? defaultVal),
    } as unknown as ConfigService;
    return new GeminiIntentService(configService);
  };

  it('throws GeminiUnavailableError(missing_api_key) when GEMINI_API_KEY is absent', async () => {
    const service = createService({ GEMINI_API_KEY: '' });
    await expect(service.extractIntent('sourdough', cities)).rejects.toMatchObject({
      name: 'GeminiUnavailableError',
      reason: 'missing_api_key',
    });
  });

  it('parses and validates well-formed Gemini JSON output', () => {
    const service = createService({});
    const validJson = JSON.stringify({
      productQuery: 'sweets',
      keywords: ['sweets', 'mithai'],
      quantity: 2,
      unit: 'kg',
      category: 'Grocery',
      locationPreference: 'Indiranagar',
      pickupPreference: 'Tomorrow Morning',
      pickupSlotId: 'tomorrow-morning',
      openOnly: false,
      confidence: 0.94,
      needsClarification: false,
      clarificationPrompt: null,
    });

    const parsed = service.parseAndValidateResponse(
      validJson,
      'I want 2 kg sweets for tomorrow in Indiranagar',
      cities,
    );

    expect(parsed.productQuery).toBe('sweets');
    expect(parsed.quantity).toBe(2);
    expect(parsed.unit).toBe('kg');
    expect(parsed.category).toBe('Grocery');
    expect(parsed.cityId).toBe('bengaluru');
    expect(parsed.pickupPreference).toBe('Tomorrow Morning');
    expect(parsed.confidence).toBe(0.94);
    expect(parsed.needsClarification).toBe(false);
  });

  it('rejects malformed JSON and invalid field types cleanly', () => {
    const service = createService({});

    expect(() => service.parseAndValidateResponse('not-json', 'cake', cities)).toThrow(
      GeminiUnavailableError,
    );

    expect(() =>
      service.parseAndValidateResponse(
        JSON.stringify({
          keywords: ['cake'],
          quantity: -2,
          openOnly: false,
          confidence: 0.8,
          needsClarification: false,
        }),
        'cake',
        cities,
      ),
    ).toThrow(GeminiUnavailableError);

    expect(() =>
      service.parseAndValidateResponse(
        JSON.stringify({
          keywords: 'not-an-array',
          openOnly: false,
          confidence: 1.5,
          needsClarification: false,
        }),
        'cake',
        cities,
      ),
    ).toThrow(GeminiUnavailableError);
  });

  it('classifies SDK timeouts and 429 rate limits as typed fallback errors', async () => {
    const service = createService({
      GEMINI_API_KEY: 'test-dummy-key',
      GEMINI_TIMEOUT_MS: '500',
    });

    const rateLimitErr = Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
    const mockGenerate = jest.fn().mockRejectedValue(rateLimitErr);
    (service as unknown as { client: { models: { generateContent: jest.Mock } }; cachedApiKey: string }).client = {
      models: { generateContent: mockGenerate },
    };
    (service as unknown as { cachedApiKey: string }).cachedApiKey = 'test-dummy-key';

    await expect(service.extractIntent('coffee', cities)).rejects.toMatchObject({
      reason: 'rate_limit',
    });

    const timeoutErr = Object.assign(new Error('Request aborted due to timeout'), {
      name: 'AbortError',
    });
    mockGenerate.mockRejectedValueOnce(timeoutErr);
    await expect(service.extractIntent('coffee', cities)).rejects.toMatchObject({
      reason: 'timeout',
    });
  });

  it('validates optional radiusKm and requestedItems fields in Gemini JSON output', () => {
    const service = createService({});
    const parsed = service.parseAndValidateResponse(
      JSON.stringify({
        productQuery: 'bread and eggs',
        keywords: ['bread', 'eggs'],
        requestedItems: ['bread', 'eggs'],
        radiusKm: 5,
        quantity: null,
        unit: null,
        category: null,
        cityName: 'Bengaluru',
        locationPreference: 'Bengaluru',
        pickupPreference: null,
        openOnly: false,
        confidence: 0.9,
        needsClarification: false,
        clarificationPrompt: null,
      }),
      'I need bread and eggs within 5 km',
      cities,
    );

    expect(parsed.radiusKm).toBe(5);
    expect(parsed.requestedItems).toEqual(['bread', 'eggs']);

    const clamped = service.parseAndValidateResponse(
      JSON.stringify({
        productQuery: 'bread',
        keywords: ['bread'],
        radiusKm: -4,
        openOnly: false,
        confidence: 0.9,
        needsClarification: false,
      }),
      'bread',
      cities,
    );
    expect(clamped.radiusKm).toBeNull();
  });
});
