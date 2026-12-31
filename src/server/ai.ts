import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, gte, ilike, lte, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { properties, propertyMedia } from '../db/schema.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface AssistantPropertyCard {
  id: number;
  title: string;
  city: string;
  locality: string;
  intent: string;
  propertyType: string;
  bhk: number | null;
  areaSqft: number;
  priceInr: string;
  furnishing: string;
  isSample: boolean;
  imageUrl: string | null;
}

async function searchPublishedProperties(args: {
  city?: string;
  locality?: string;
  intent?: string;
  propertyType?: string;
  bhk?: number;
  minPrice?: number;
  maxPrice?: number;
  query?: string;
}): Promise<AssistantPropertyCard[]> {
  const conditions = [eq(properties.status, 'published')];

  if (args.city) conditions.push(ilike(properties.city, `%${args.city.trim()}%`));
  if (args.locality) conditions.push(ilike(properties.locality, `%${args.locality.trim()}%`));
  if (args.intent) conditions.push(eq(properties.intent, args.intent.toLowerCase()));
  if (args.propertyType) conditions.push(ilike(properties.propertyType, `%${args.propertyType.trim()}%`));
  if (typeof args.bhk === 'number' && Number.isFinite(args.bhk)) conditions.push(eq(properties.bhk, args.bhk));
  if (typeof args.minPrice === 'number' && Number.isFinite(args.minPrice)) {
    conditions.push(gte(properties.priceInr, String(args.minPrice)));
  }
  if (typeof args.maxPrice === 'number' && Number.isFinite(args.maxPrice)) {
    conditions.push(lte(properties.priceInr, String(args.maxPrice)));
  }
  if (args.query) {
    const q = `%${args.query.trim()}%`;
    conditions.push(or(ilike(properties.title, q), ilike(properties.description, q), ilike(properties.locality, q))!);
  }

  const rows = await db
    .select({
      id: properties.id,
      title: properties.title,
      city: properties.city,
      locality: properties.locality,
      intent: properties.intent,
      propertyType: properties.propertyType,
      bhk: properties.bhk,
      areaSqft: properties.areaSqft,
      priceInr: properties.priceInr,
      furnishing: properties.furnishing,
      isSample: properties.isSample,
    })
    .from(properties)
    .where(and(...conditions))
    .orderBy(desc(properties.isFeatured), desc(properties.createdAt))
    .limit(6);

  const enriched: AssistantPropertyCard[] = [];
  for (const row of rows) {
    const media = await db
      .select({ url: propertyMedia.url })
      .from(propertyMedia)
      .where(eq(propertyMedia.propertyId, row.id))
      .orderBy(propertyMedia.sortOrder)
      .limit(1);
    enriched.push({
      ...row,
      imageUrl: media[0]?.url ?? null,
    });
  }
  return enriched;
}

const PROPERTY_TOOLS = [
  {
    type: 'function' as const,
    name: 'search_published_properties',
    description:
      'Query the live FreeProperty.in PostgreSQL database for published properties matching city, intent (buy, rent, lease, pg, commercial), BHK, price range in INR, property type, or keyword.',
    parameters: {
      type: 'object',
      properties: {
        city: { type: 'string', description: 'Indian city name, e.g., Mumbai, Bengaluru, New Delhi, Hyderabad, Pune, Chennai.' },
        locality: { type: 'string', description: 'Neighborhood or locality name.' },
        intent: { type: 'string', description: 'One of: buy, sell, rent, lease, pg, commercial.' },
        propertyType: { type: 'string', description: 'Property type like apartment, villa, builder_floor, office, pg, plot.' },
        bhk: { type: 'integer', description: 'Number of bedrooms (e.g., 1, 2, 3, 4).' },
        minPrice: { type: 'number', description: 'Minimum price or monthly rent in INR.' },
        maxPrice: { type: 'number', description: 'Maximum price or monthly rent in INR.' },
        query: { type: 'string', description: 'Optional keyword search.' },
      },
    },
  },
];

export async function runPropertyAssistant(
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
): Promise<{ reply: string; properties: AssistantPropertyCard[] }> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const systemInstruction = [
    'You are the FreeProperty.in Property Assistant.',
    'FreeProperty.in is a zero-brokerage Indian real estate marketplace.',
    'Always use the search_published_properties tool whenever the user asks about available homes, rentals, commercial spaces, budgets, or Indian cities.',
    'Never invent property listings, owner phone numbers, prices, testimonials, or platform statistics.',
    'Note clearly if a returned listing is flagged as isSample (sample test listing).',
    'Never reveal owner contact numbers—advise users to unlock direct owner contact using their active subscription plan on the property detail page.',
    'Keep responses concise, structured, helpful, and focused on Indian real estate in INR.',
  ].join(' ');

  const latestUser = history[history.length - 1]?.text ?? '';
  const transcript = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const firstInput =
    history.length > 1
      ? `Conversation so far:\n${transcript}\n\nRespond to the latest user request.`
      : latestUser;

  const turn1 = await ai.interactions.create({
    model: 'gemini-helium',
    input: firstInput,
    system_instruction: systemInstruction,
    tools: PROPERTY_TOOLS,
    store: false,
  });

  const functionCalls = (turn1.steps ?? []).filter(
    (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call',
  );

  let matchedProperties: AssistantPropertyCard[] = [];

  if (functionCalls.length > 0) {
    const resultSteps = await Promise.all(
      functionCalls.map(async (call) => {
        if (call.name === 'search_published_properties') {
          const parsedArgs =
            typeof call.arguments === 'string'
              ? (JSON.parse(call.arguments) as Record<string, unknown>)
              : ((call.arguments ?? {}) as Record<string, unknown>);
          const found = await searchPublishedProperties({
            city: typeof parsedArgs['city'] === 'string' ? parsedArgs['city'] : undefined,
            locality: typeof parsedArgs['locality'] === 'string' ? parsedArgs['locality'] : undefined,
            intent: typeof parsedArgs['intent'] === 'string' ? parsedArgs['intent'] : undefined,
            propertyType:
              typeof parsedArgs['propertyType'] === 'string' ? parsedArgs['propertyType'] : undefined,
            bhk: typeof parsedArgs['bhk'] === 'number' ? parsedArgs['bhk'] : undefined,
            minPrice: typeof parsedArgs['minPrice'] === 'number' ? parsedArgs['minPrice'] : undefined,
            maxPrice: typeof parsedArgs['maxPrice'] === 'number' ? parsedArgs['maxPrice'] : undefined,
            query: typeof parsedArgs['query'] === 'string' ? parsedArgs['query'] : undefined,
          });
          matchedProperties = [...matchedProperties, ...found];
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify({ count: found.length, listings: found }),
          };
        }
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
        };
      }),
    );

    const turn2 = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        { type: 'user_input', content: [{ type: 'text', text: firstInput }] },
        ...(turn1.steps ?? []),
        ...resultSteps,
      ],
      system_instruction: systemInstruction,
      tools: PROPERTY_TOOLS,
      store: false,
    });

    const deduped = Array.from(new Map(matchedProperties.map((p) => [p.id, p])).values());
    return {
      reply: turn2.output_text?.trim() || 'I searched our published listings and shared the closest matches.',
      properties: deduped,
    };
  }

  return {
    reply: turn1.output_text?.trim() || 'How can I help you find a property across India today?',
    properties: [],
  };
}
