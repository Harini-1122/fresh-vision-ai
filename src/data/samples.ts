import type { SampleProduceItem } from '../types/inspection';

export const SAMPLE_PRODUCE_ITEMS: SampleProduceItem[] = [
  {
    id: 'fresh-apple',
    name: 'Gala Apple (Lot A-104)',
    expectedLabel: 'Fresh',
    produceType: 'Apple',
    description: 'Clean glossy skin, intact stem, uniform striping.',
    src: '/src/assets/images/sample_fresh_apple_1797952368800.jpg',
  },
  {
    id: 'rotten-apple',
    name: 'Apple Decay (Lot A-119)',
    expectedLabel: 'Rotten',
    produceType: 'Apple',
    description: 'Sunken enzymatic bruise and pale surface mold near stem.',
    src: '/src/assets/images/sample_rotten_apple_1797952370743.jpg',
  },
  {
    id: 'fresh-banana',
    name: 'Cavendish Hand (Lot B-202)',
    expectedLabel: 'Fresh',
    produceType: 'Banana',
    description: 'Smooth yellow peel, firm crown, green stem tips.',
    src: '/src/assets/images/sample_fresh_banana_1797952375264.jpg',
  },
  {
    id: 'rotten-banana',
    name: 'Banana Overripe (Lot B-214)',
    expectedLabel: 'Rotten',
    produceType: 'Banana',
    description: 'Dark necrosis blotches and longitudinal peel split.',
    src: '/src/assets/images/sample_rotten_banana_1797952371339.jpg',
  },
  {
    id: 'rotten-tomato',
    name: 'Roma Tomato (Lot T-308)',
    expectedLabel: 'Rotten',
    produceType: 'Tomato',
    description: 'Cracked soft-rot lesion with fuzzy gray-green fungal cluster.',
    src: '/src/assets/images/sample_rotten_tomato_1797952373480.jpg',
  },
];
