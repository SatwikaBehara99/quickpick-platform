import { GoogleGenAI, Type } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmartSearchIntent } from '@quickpick/shared-types';
import {
  ALLOWED_SHOP_CATEGORIES,
  CityContextItem,
  extractRadiusKm,
  extractRequestedItems,
  resolveCityOrLocation,
} from './deterministic-intent.util';

export type GeminiFailureReason =
  | 'missing_api_key'
  | 'timeout'
  | 'rate_limit'
  | 'invalid_response'
  | 'upstream_error';

export class GeminiUnavailableError extends Error {
  constructor(
    public readonly reason: GeminiFailureReason,
    message: string,
  ) {
    super(message);
    this.name = 'GeminiUnavailableError';
  }
}

interface RawGeminiIntentPayload {
  productQuery?: unknown;
  keywords?: unknown;
  requestedItems?: unknown;
  quantity?: unknown;
  unit?: unknown;
  category?: unknown;
  locationPreference?: unknown;
  radiusKm?: unknown;
  pickupPreference?: unknown;
  pickupSlotId?: unknown;
  openOnly?: unknown;
  confidence?: unknown;
  needsClarification?: unknown;
  clarificationPrompt?: unknown;
}

const VALID_SLOT_IDS = new Set([
  'asap',
  'slot-1',
  'slot-2',
  'slot-3',
  'tomorrow-morning',
]);

/** Backend-only Gemini client enforcing strict timeouts, structured JSON schema, and response validation. */
@Injectable()
export class GeminiIntentService {
  private readonly logger = new Logger(GeminiIntentService.name);
  private client: GoogleGenAI | null = null;
  private cachedApiKey = '';

  constructor(private readonly configService: ConfigService) { }

  getModelName(): string {
    return (
      this.configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite') ||
      'gemini-3.5-flash-lite'
    );
  }

  /** Extracts validated SmartSearchIntent using Google Gemini SDK, throwing typed error on failure. */
  async extractIntent(
    query: string,
    cities: CityContextItem[],
  ): Promise<{ intent: SmartSearchIntent; model: string }> {
    const apiKey = (this.configService.get<string>('GEMINI_API_KEY', '') || '').trim();
    if (!apiKey) {
      throw new GeminiUnavailableError(
        'missing_api_key',
        'GEMINI_API_KEY is not configured.',
      );
    }

    const model = this.getModelName();
    const timeoutMsRaw = Number(
      this.configService.get<string>('GEMINI_TIMEOUT_MS', '8000'),
    );
    const timeoutMs =
      Number.isFinite(timeoutMsRaw) && timeoutMsRaw >= 500 && timeoutMsRaw <= 30000
        ? timeoutMsRaw
        : 8000;

    if (!this.client || this.cachedApiKey !== apiKey) {
      this.client = new GoogleGenAI({ apiKey });
      this.cachedApiKey = apiKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const citySummary = cities
        .map((c) => `${c.name} (id:${c.id}, neighborhoods: ${c.neighborhoods.join(', ')})`)
        .join('; ');

      const prompt = [
        'You are the query understanding parser for Quick Pick, a local shop pickup marketplace.',
        'Extract ONLY structured intent from the customer search text. NEVER generate SQL, product prices, or invent locations/pickup times not present in the query.',
        `Allowed shop categories: ${ALLOWED_SHOP_CATEGORIES.join(', ')} (or null if unspecified/unclear).`,
        `Supported cities: ${citySummary}.`,
        'Rules:',
        '- Set quantity and unit strictly from user input (e.g. "4 mirapakaya bajjis" -> quantity=4, unit=null; "2 kg sweets" -> quantity=2, unit="kg"). Never guess quantity.',
        '- Extract requestedItems as an array of distinct product names whenever 2+ items are requested (e.g. "I need bread and eggs from the same shop" -> ["bread", "eggs"]). Leave empty [] for single-item or shop-only searches.',
        '- Extract radiusKm when specified (e.g. "within 5 km" -> 5, "within 3 km" -> 3), or default radiusKm=5 when user says "near me"/"nearby" without specifying distance. Leave null if no radius/nearby intent is present.',
        '- Never strip or keep distance words ("within", "5 km") in keywords or productQuery.',
        '- Never invent locationPreference or pickupPreference if the user did not mention one.',
        '- Valid pickupSlotId values: "asap", "slot-1", "slot-2", "slot-3", "tomorrow-morning", or null.',
        '- If the request is too vague to search meaningfully (e.g. "hello", "something good"), set needsClarification=true and provide a concise clarificationPrompt.',
        `Customer query: ${JSON.stringify(query)}`,
      ].join('\n');

      const response = await this.client.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.1,
          abortSignal: controller.signal,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              productQuery: { type: Type.STRING, nullable: true },
              keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              requestedItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              quantity: { type: Type.NUMBER, nullable: true },
              unit: { type: Type.STRING, nullable: true },
              category: { type: Type.STRING, nullable: true },
              locationPreference: { type: Type.STRING, nullable: true },
              radiusKm: { type: Type.NUMBER, nullable: true },
              pickupPreference: { type: Type.STRING, nullable: true },
              pickupSlotId: { type: Type.STRING, nullable: true },
              openOnly: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              needsClarification: { type: Type.BOOLEAN },
              clarificationPrompt: { type: Type.STRING, nullable: true },
            },
            required: [
              'keywords',
              'openOnly',
              'confidence',
              'needsClarification',
            ],
          },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new GeminiUnavailableError(
          'invalid_response',
          'Gemini returned an empty response.',
        );
      }

      const intent = this.parseAndValidateResponse(rawText, query, cities);
      return { intent, model };
    } catch (err) {
      if (err instanceof GeminiUnavailableError) {
        throw err;
      }
      const classified = this.classifySdkError(err, controller.signal.aborted);
      this.logger.warn(`Gemini fallback triggered (${classified.reason})`);
      throw classified;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Strictly validates Gemini JSON payload before allowing any downstream catalog search. */
  parseAndValidateResponse(
    rawJson: string,
    rawQuery: string,
    cities: CityContextItem[],
  ): SmartSearchIntent {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new GeminiUnavailableError(
        'invalid_response',
        'Gemini output was not valid JSON.',
      );
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new GeminiUnavailableError(
        'invalid_response',
        'Gemini output must be a JSON object.',
      );
    }

    const data = parsed as RawGeminiIntentPayload;

    if (
      typeof data.confidence !== 'number' ||
      !Number.isFinite(data.confidence) ||
      data.confidence < 0 ||
      data.confidence > 1
    ) {
      throw new GeminiUnavailableError(
        'invalid_response',
        'Gemini confidence must be a finite number in [0, 1].',
      );
    }

    if (typeof data.needsClarification !== 'boolean' || typeof data.openOnly !== 'boolean') {
      throw new GeminiUnavailableError(
        'invalid_response',
        'Gemini boolean intent fields are invalid.',
      );
    }

    const productQuery =
      typeof data.productQuery === 'string'
        ? data.productQuery.trim().slice(0, 120)
        : data.productQuery === null || data.productQuery === undefined
          ? ''
          : this.throwInvalid('Invalid productQuery type');

    if (!Array.isArray(data.keywords) || data.keywords.some((k) => typeof k !== 'string')) {
      throw new GeminiUnavailableError(
        'invalid_response',
        'Gemini keywords must be an array of strings.',
      );
    }
    const keywords = Array.from(
      new Set(
        data.keywords
          .map((k) => k.trim().toLowerCase())
          .filter((k) => k.length > 0 && k.length <= 40),
      ),
    ).slice(0, 12);

    let quantity: number | null = null;
    if (data.quantity !== null && data.quantity !== undefined) {
      if (
        typeof data.quantity !== 'number' ||
        !Number.isFinite(data.quantity) ||
        data.quantity <= 0 ||
        data.quantity > 1000
      ) {
        throw new GeminiUnavailableError(
          'invalid_response',
          'Gemini quantity must be a positive number up to 1000.',
        );
      }
      quantity = Number.isInteger(data.quantity)
        ? data.quantity
        : Math.max(1, Math.round(data.quantity));
    }

    const unit =
      typeof data.unit === 'string' && data.unit.trim().length > 0
        ? data.unit.trim().slice(0, 24)
        : null;

    let category: string | null = null;
    if (typeof data.category === 'string' && data.category.trim().length > 0) {
      const matched = ALLOWED_SHOP_CATEGORIES.find(
        (c) => c.toLowerCase() === String(data.category).trim().toLowerCase(),
      );
      category = matched ?? null;
    }

    const rawLocationPref =
      typeof data.locationPreference === 'string' && data.locationPreference.trim().length > 0
        ? data.locationPreference.trim().slice(0, 64)
        : null;

    const resolvedLocation = resolveCityOrLocation(
      rawLocationPref ?? rawQuery,
      (rawLocationPref ?? rawQuery).toLowerCase(),
      cities,
    );

    const parsedRadius =
      typeof data.radiusKm === 'number' &&
        Number.isFinite(data.radiusKm) &&
        data.radiusKm >= 1 &&
        data.radiusKm <= 50
        ? Math.round(data.radiusKm * 10) / 10
        : null;
    const radiusKm = parsedRadius ?? extractRadiusKm(rawQuery.toLowerCase());

    const rawRequested = Array.isArray(data.requestedItems)
      ? Array.from(
        new Set(
          data.requestedItems
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim().toLowerCase())
            .filter((item) => item.length > 0 && item.length <= 60),
        ),
      ).slice(0, 6)
      : [];
    const requestedItems =
      rawRequested.length >= 2
        ? rawRequested
        : extractRequestedItems(rawQuery, resolvedLocation.strippedLocationTokens);

    const pickupSlotId =
      typeof data.pickupSlotId === 'string' && VALID_SLOT_IDS.has(data.pickupSlotId.trim())
        ? data.pickupSlotId.trim()
        : null;

    const slotLabelFallback: Record<string, string> = {
      asap: 'Express (15–20 mins)',
      'slot-1': 'Afternoon Window',
      'slot-2': 'Evening Express',
      'slot-3': 'Evening Pickup',
      'tomorrow-morning': 'Tomorrow Morning',
    };

    const rawPickupPreference =
      typeof data.pickupPreference === 'string' && data.pickupPreference.trim().length > 0
        ? data.pickupPreference.trim().slice(0, 48)
        : null;
    const pickupPreference =
      rawPickupPreference ?? (pickupSlotId ? slotLabelFallback[pickupSlotId] ?? null : null);

    const clarificationPrompt =
      typeof data.clarificationPrompt === 'string' && data.clarificationPrompt.trim().length > 0
        ? data.clarificationPrompt.trim().slice(0, 200)
        : null;

    return {
      rawQuery: rawQuery.trim(),
      productQuery,
      keywords,
      requestedItems,
      quantity,
      unit,
      category,
      cityId: resolvedLocation.cityId,
      cityName: resolvedLocation.cityName,
      locationPreference: rawLocationPref ?? resolvedLocation.locationPreference,
      radiusKm,
      pickupPreference,
      pickupSlotId,
      openOnly: data.openOnly,
      confidence: Number(data.confidence.toFixed(2)),
      needsClarification: data.needsClarification,
      clarificationPrompt,
    };
  }

  private throwInvalid(msg: string): never {
    throw new GeminiUnavailableError('invalid_response', msg);
  }

  private classifySdkError(err: unknown, wasAborted: boolean): GeminiUnavailableError {
    const status = (err as { status?: number })?.status;
    const name = (err as { name?: string })?.name ?? '';
    const message = (err as { message?: string })?.message ?? 'Gemini request failed';

    if (wasAborted || name === 'AbortError' || /timeout|timed out|aborted/i.test(message)) {
      return new GeminiUnavailableError('timeout', 'Gemini request timed out.');
    }
    if (status === 429 || /429|quota|rate limit|resource_exhausted/i.test(message)) {
      return new GeminiUnavailableError('rate_limit', 'Gemini rate limit or quota reached.');
    }
    return new GeminiUnavailableError('upstream_error', 'Gemini service is unavailable.');
  }
}
