import { ShopStatus } from '@quickpick/shared-types';
import {
  AiParsedIntent,
  CityOption,
  DemoShop,
  PickupSlot,
  ShopCategory,
} from '@/types/customer';

export const DEMO_CITIES: CityOption[] = [
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    state: 'Karnataka',
    latitude: 12.9716,
    longitude: 77.5946,
    neighborhoods: ['Indiranagar', 'Koramangala', 'Jayanagar'],
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    latitude: 19.076,
    longitude: 72.8777,
    neighborhoods: ['Bandra West', 'Lower Parel', 'Powai'],
  },
  {
    id: 'hyderabad',
    name: 'Hyderabad',
    state: 'Telangana',
    latitude: 17.385,
    longitude: 78.4867,
    neighborhoods: ['Jubilee Hills', 'Banjara Hills', 'Gachibowli'],
  },
  {
    id: 'delhi',
    name: 'New Delhi',
    state: 'Delhi NCR',
    latitude: 28.6139,
    longitude: 77.209,
    neighborhoods: ['Hauz Khas', 'Khan Market', 'Connaught Place'],
  },
  {
    id: 'pune',
    name: 'Pune',
    state: 'Maharashtra',
    latitude: 18.5204,
    longitude: 73.8567,
    neighborhoods: ['Koregaon Park', 'Kothrud', 'Baner'],
  },
];

export const SHOP_CATEGORIES: ShopCategory[] = [
  'All',
  'Bakery',
  'Coffee',
  'Grocery',
  'Pharmacy',
  'Produce',
  'Specialty',
];

export const PICKUP_SLOTS: PickupSlot[] = [
  {
    id: 'asap',
    label: 'Express Pickup',
    windowText: 'Ready in 15–20 mins',
    badge: 'Fastest',
  },
  {
    id: 'slot-1',
    label: 'Afternoon Window',
    windowText: 'Today, 1:00 PM – 1:30 PM',
  },
  {
    id: 'slot-2',
    label: 'Tea-Time Window',
    windowText: 'Today, 4:30 PM – 5:00 PM',
  },
  {
    id: 'slot-3',
    label: 'Evening Commute',
    windowText: 'Today, 6:30 PM – 7:00 PM',
  },
];

export const AI_SAMPLE_PROMPTS = [
  'Fresh sourdough bread or croissants under ₹250 open now',
  'Quick iced oat latte ready in 15 mins',
  'Organic fruits and cold-pressed juice nearby',
  'Everyday pharmacy wellness kit open now',
];

export const DEMO_SHOPS: DemoShop[] = [
  {
    id: 'shop-hearth-crumb',
    name: 'Hearth & Crumb Bakehouse',
    cityId: 'bengaluru',
    neighborhood: 'Indiranagar 100ft Rd',
    category: 'Bakery',
    tagline: 'Small-batch naturally leavened loaves & morning viennoiserie',
    description:
      'Neighborhood sourdough bakery baking fresh batches every two hours. Pre-order loaves before they sell out and collect from the express bread shelf.',
    address: '412, 100 Feet Road, Indiranagar, Bengaluru',
    latitude: 12.9784,
    longitude: 77.6408,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.9,
    reviewCount: 284,
    prepMinutesMin: 10,
    prepMinutesMax: 15,
    openHours: '7:30 AM – 8:30 PM',
    pickupInstructions: 'Use the side window labeled "Quick Pick Express" beside the bread counter.',
    accentGradient: 'from-amber-500/20 via-orange-500/10 to-rose-500/10',
    products: [
      {
        id: 'prod-hc-1',
        shopId: 'shop-hearth-crumb',
        name: 'Country Sourdough Boule',
        category: 'Loaves',
        description: '36-hour fermented organic wheat loaf with crisp caramelized crust.',
        priceMinor: 22000,
        currency: 'INR',
        stockCount: 7,
        isAvailable: true,
        unitLabel: '650g loaf',
        badge: 'Bestseller',
      },
      {
        id: 'prod-hc-2',
        shopId: 'shop-hearth-crumb',
        name: 'Cultured Butter Croissant',
        category: 'Pastries',
        description: '27-layer laminated pastry baked with Normandy-style cultured butter.',
        priceMinor: 16500,
        currency: 'INR',
        stockCount: 14,
        isAvailable: true,
        unitLabel: '1 piece',
        badge: 'Warm batch',
      },
      {
        id: 'prod-hc-3',
        shopId: 'shop-hearth-crumb',
        name: 'Dark Chocolate Babka Slice',
        category: 'Pastries',
        description: 'Swirled brioche with 70% single-origin dark chocolate and sea salt.',
        priceMinor: 19000,
        currency: 'INR',
        stockCount: 3,
        isAvailable: true,
        unitLabel: '1 thick slice',
        badge: 'Low stock',
      },
      {
        id: 'prod-hc-4',
        shopId: 'shop-hearth-crumb',
        name: 'Seeded Rye Sandwich Loaf',
        category: 'Loaves',
        description: 'Toasted flax, sunflower, and pumpkin seed whole-grain rye loaf.',
        priceMinor: 24000,
        currency: 'INR',
        stockCount: 0,
        isAvailable: false,
        unitLabel: '600g loaf',
      },
    ],
  },
  {
    id: 'shop-roast-ritual',
    name: 'Roast & Ritual Coffee Bar',
    cityId: 'bengaluru',
    neighborhood: 'Koramangala 4th Block',
    category: 'Coffee',
    tagline: 'Single-estate Chikmagalur espresso & grab-and-go brews',
    description:
      'Skip the morning queue with timed espresso pulls and cold brew bottles prepared minutes before your arrival.',
    address: '88, 1st Main Road, Koramangala 4th Block, Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.8,
    reviewCount: 412,
    prepMinutesMin: 8,
    prepMinutesMax: 12,
    openHours: '7:00 AM – 10:00 PM',
    pickupInstructions: 'Scan or show your pickup code on the bar pickup mat near the entrance.',
    accentGradient: 'from-emerald-500/20 via-teal-500/10 to-sky-500/10',
    products: [
      {
        id: 'prod-rr-1',
        shopId: 'shop-roast-ritual',
        name: 'Iced Oat Milk Latte',
        category: 'Espresso',
        description: 'Double ristretto pulled over creamy barista oat milk and ice.',
        priceMinor: 23000,
        currency: 'INR',
        stockCount: 25,
        isAvailable: true,
        unitLabel: '320 ml',
        badge: 'Ready in 8 min',
      },
      {
        id: 'prod-rr-2',
        shopId: 'shop-roast-ritual',
        name: '18-Hour Cold Brew Bottle',
        category: 'Bottled',
        description: 'Smooth chocolate-forward Ratnagiri Estate cold brew concentrate.',
        priceMinor: 21000,
        currency: 'INR',
        stockCount: 9,
        isAvailable: true,
        unitLabel: '250 ml glass',
      },
      {
        id: 'prod-rr-3',
        shopId: 'shop-roast-ritual',
        name: 'Chikmagalur Whole Beans',
        category: 'Retail Bags',
        description: 'Medium roast washed Arabica with notes of toasted hazelnut and plum.',
        priceMinor: 48000,
        currency: 'INR',
        stockCount: 6,
        isAvailable: true,
        unitLabel: '250g bag',
      },
    ],
  },
  {
    id: 'shop-greenbasket',
    name: 'GreenBasket Neighborhood Pantry',
    cityId: 'bengaluru',
    neighborhood: 'Jayanagar 3rd Block',
    category: 'Produce',
    tagline: 'Farm-direct seasonal produce, dairy & cold-pressed juices',
    description:
      'Curated daily harvest baskets packed in recyclable kraft totes so your weekly produce pickup takes under 60 seconds.',
    address: '19, 11th Main Road, Jayanagar 3rd Block, Bengaluru',
    latitude: 12.9299,
    longitude: 77.5838,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.7,
    reviewCount: 196,
    prepMinutesMin: 12,
    prepMinutesMax: 18,
    openHours: '8:00 AM – 9:30 PM',
    pickupInstructions: 'Ask at Counter 1 for pre-packed Quick Pick kraft totes.',
    accentGradient: 'from-lime-500/20 via-emerald-500/10 to-green-500/10',
    products: [
      {
        id: 'prod-gb-1',
        shopId: 'shop-greenbasket',
        name: 'Organic Baby Spinach & Greens Box',
        category: 'Leafy Greens',
        description: 'Hydroponic washed spinach, arugula, and romaine crisp mix.',
        priceMinor: 14500,
        currency: 'INR',
        stockCount: 11,
        isAvailable: true,
        unitLabel: '250g pack',
        badge: 'Harvested today',
      },
      {
        id: 'prod-gb-2',
        shopId: 'shop-greenbasket',
        name: 'Cold-Pressed Valencia & Ginger',
        category: 'Juices',
        description: 'Unpasteurized citrus and fresh ginger pressed every morning.',
        priceMinor: 16000,
        currency: 'INR',
        stockCount: 8,
        isAvailable: true,
        unitLabel: '300 ml',
      },
      {
        id: 'prod-gb-3',
        shopId: 'shop-greenbasket',
        name: 'A2 Glass-Bottle Milk',
        category: 'Dairy',
        description: 'Single-origin farm fresh Gir cow milk in returnable glass bottle.',
        priceMinor: 11000,
        currency: 'INR',
        stockCount: 16,
        isAvailable: true,
        unitLabel: '1 Litre',
      },
    ],
  },
  {
    id: 'shop-vitalcare',
    name: 'VitalCare Corner Pharmacy',
    cityId: 'mumbai',
    neighborhood: 'Bandra West',
    category: 'Pharmacy',
    tagline: 'OTC wellness essentials, hydration & daily care kits ready fast',
    description:
      'Licensed neighborhood chemist with pre-packed OTC wellness, first-aid, and daily nutrition items ready for discreet express pickup.',
    address: '24, Pali Hill Road, Bandra West, Mumbai',
    latitude: 19.0607,
    longitude: 72.8295,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.9,
    reviewCount: 318,
    prepMinutesMin: 10,
    prepMinutesMax: 15,
    openHours: '8:00 AM – 11:00 PM',
    pickupInstructions: 'Proceed directly to the Fast-Track Pickup window on the left.',
    accentGradient: 'from-sky-500/20 via-indigo-500/10 to-cyan-500/10',
    products: [
      {
        id: 'prod-vc-1',
        shopId: 'shop-vitalcare',
        name: 'Travel First-Aid Compact Kit',
        category: 'First Aid',
        description: 'Bandages, antiseptic wipes, gauze pads, and soothing balm pouch.',
        priceMinor: 29500,
        currency: 'INR',
        stockCount: 12,
        isAvailable: true,
        unitLabel: '24-piece pouch',
        badge: 'Express ready',
      },
      {
        id: 'prod-vc-2',
        shopId: 'shop-vitalcare',
        name: 'Electrolyte Hydration Pack (10s)',
        category: 'Wellness',
        description: 'Zero-sugar citrus electrolyte sachets for daily recovery.',
        priceMinor: 21000,
        currency: 'INR',
        stockCount: 18,
        isAvailable: true,
        unitLabel: 'Box of 10',
      },
      {
        id: 'prod-vc-3',
        shopId: 'shop-vitalcare',
        name: 'SPF 50 Mineral Sunscreen Gel',
        category: 'Skin Care',
        description: 'Lightweight non-comedogenic broad-spectrum daily sunscreen.',
        priceMinor: 54000,
        currency: 'INR',
        stockCount: 4,
        isAvailable: true,
        unitLabel: '50 ml tube',
      },
    ],
  },
  {
    id: 'shop-milan-grocers',
    name: 'Milan Provisions & Gourmet',
    cityId: 'mumbai',
    neighborhood: 'Lower Parel',
    category: 'Grocery',
    tagline: 'Artisanal pantry staples, imported olive oils & fresh cheeses',
    description:
      'Neighborhood gourmet grocer offering pre-packed charcuterie essentials, pasta, sauces, and everyday pantry refills.',
    address: '104, Senapati Bapat Marg, Lower Parel, Mumbai',
    latitude: 18.9977,
    longitude: 72.8303,
    status: ShopStatus.APPROVED,
    isOpen: true,
    rating: 4.6,
    reviewCount: 148,
    prepMinutesMin: 15,
    prepMinutesMax: 20,
    openHours: '9:00 AM – 9:30 PM',
    pickupInstructions: 'Show your 6-digit pickup pass at the chilled pickup locker.',
    accentGradient: 'from-violet-500/20 via-purple-500/10 to-fuchsia-500/10',
    products: [
      {
        id: 'prod-mg-1',
        shopId: 'shop-milan-grocers',
        name: 'Fresh Buffalo Mozzarella',
        category: 'Chilled Dairy',
        description: 'Hand-spun creamy mozzarella packed in brine.',
        priceMinor: 28500,
        currency: 'INR',
        stockCount: 5,
        isAvailable: true,
        unitLabel: '200g tub',
      },
      {
        id: 'prod-mg-2',
        shopId: 'shop-milan-grocers',
        name: 'Bronze-Die Rigatoni Pasta',
        category: 'Pantry',
        description: 'Slow-dried durum wheat pasta crafted for sauce cling.',
        priceMinor: 24500,
        currency: 'INR',
        stockCount: 15,
        isAvailable: true,
        unitLabel: '500g box',
      },
    ],
  },
  {
    id: 'shop-petal-stem',
    name: 'Petal & Stem Studio',
    cityId: 'hyderabad',
    neighborhood: 'Jubilee Hills',
    category: 'Specialty',
    tagline: 'Seasonal wrapped bouquets, indoor plants & greeting cards',
    description:
      'Reserve hand-tied fresh floral wraps before dinner or celebrations and pick them up hydrated and gift-ready.',
    address: 'Plot 52, Road No. 36, Jubilee Hills, Hyderabad',
    latitude: 17.4326,
    longitude: 78.4071,
    status: ShopStatus.APPROVED,
    isOpen: false,
    rating: 4.9,
    reviewCount: 94,
    prepMinutesMin: 20,
    prepMinutesMax: 25,
    openHours: '10:00 AM – 8:00 PM',
    pickupInstructions: 'Opens tomorrow at 10:00 AM. Pre-orders scheduled for next open slot.',
    accentGradient: 'from-pink-500/20 via-rose-500/10 to-amber-500/10',
    products: [
      {
        id: 'prod-ps-1',
        shopId: 'shop-petal-stem',
        name: 'Sunlit Eucalyptus & Rose Wrap',
        category: 'Bouquets',
        description: '12 garden roses paired with fragrant silver dollar eucalyptus.',
        priceMinor: 69000,
        currency: 'INR',
        stockCount: 6,
        isAvailable: true,
        unitLabel: 'Hand-tied bouquet',
        badge: 'Gift ready',
      },
      {
        id: 'prod-ps-2',
        shopId: 'shop-petal-stem',
        name: 'Ceramic Potted Snake Plant',
        category: 'Indoor Plants',
        description: 'Low-maintenance air-purifying sansevieria in matte stoneware.',
        priceMinor: 49000,
        currency: 'INR',
        stockCount: 4,
        isAvailable: true,
        unitLabel: '5-inch pot',
      },
    ],
  },
];

export function formatPriceMinor(priceMinor: number, currency = 'INR'): string {
  const major = priceMinor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: major % 1 === 0 ? 0 : 2,
  }).format(major);
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 10) / 10;
}

const STOP_WORDS = new Set([
  'fresh',
  'near',
  'nearby',
  'me',
  'under',
  'below',
  'less',
  'than',
  'open',
  'now',
  'ready',
  'in',
  'mins',
  'minutes',
  'quick',
  'and',
  'or',
  'with',
  'for',
  'the',
  'a',
  'an',
  'rs',
  'inr',
]);

export function parseAiPreviewIntent(rawQuery: string): AiParsedIntent {
  const normalized = rawQuery.toLowerCase().trim();

  let detectedCategory: ShopCategory | null = null;
  if (/(bread|sourdough|croissant|bakery|pastry|loaf|babka)/.test(normalized)) {
    detectedCategory = 'Bakery';
  } else if (/(coffee|latte|espresso|cold brew|beans|cafe)/.test(normalized)) {
    detectedCategory = 'Coffee';
  } else if (/(fruit|spinach|greens|juice|produce|milk|veggie)/.test(normalized)) {
    detectedCategory = 'Produce';
  } else if (/(pharmacy|medicine|first aid|sunscreen|wellness|electrolyte)/.test(normalized)) {
    detectedCategory = 'Pharmacy';
  } else if (/(grocery|pasta|cheese|mozzarella|pantry)/.test(normalized)) {
    detectedCategory = 'Grocery';
  } else if (/(flower|bouquet|plant|gift)/.test(normalized)) {
    detectedCategory = 'Specialty';
  }

  const priceMatch = normalized.match(/(?:under|below|<|₹|rs\.?)\s*(\d{2,5})/i);
  const maxPriceMinor = priceMatch ? Number(priceMatch[1]) * 100 : null;

  const openOnly = /(open now|currently open|open)/.test(normalized);
  const fastPrepOnly = /(15\s*min|10\s*min|fast|quick|asap)/.test(normalized);

  const keywords = normalized
    .replace(/[₹,?!.]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));

  return {
    rawQuery,
    keywords,
    detectedCategory,
    maxPriceMinor,
    openOnly,
    fastPrepOnly,
  };
}
