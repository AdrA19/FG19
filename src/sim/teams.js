import { makeRng } from './vec.js';
import { peopleOf } from './squads.js';

// Made-up clubs, in three leagues. One line each:
//   name, short, pattern, shirt, shorts, socks, keeper, trim, rating,
//   formation, build-up, press, ground, stands (tiers), roof, bowl, mowing
// `rating` (80 is average) is how good their players are, the next three
// are how they line up when the computer runs them, and the rest is their
// ground (see render/ground.js): roof 'all' | 'sides' | 'main'. After it, if the
// sash is in two colours, the other one.
const LEAGUE_CLUBS = [
  ['FG League', 'mixed', [
    ['Harbor City', 'HBC', 'sash', '#1f5fd6', '#ffffff', '#1f5fd6', '#2dd36f', '#ffffff', 82, '4-3-3', 'balanced', 1, 'Harbor Lights', 2, 'all', true, 'stripes'],
    ['Redwood Utd', 'RWU', 'plain', '#d62b2b', '#1b1b1b', '#d62b2b', '#f5c518', '#ffffff', 84, '4-2-3-1', 'possession', 2, 'Timber Park', 2, 'sides', false, 'checks'],
    ['Northgate', 'NGT', 'hoops', '#f2f2f2', '#13254d', '#f2f2f2', '#ff7a1a', '#13254d', 80, '4-4-2', 'direct', 1, 'The Gatehouse', 2, 'all', false, 'wide'],
    ['Coastline Rovers', 'CLR', 'half', '#ffd21f', '#0d3d2a', '#ffd21f', '#9b5cff', '#0d3d2a', 78, '3-5-2', 'counter', 1, 'Seabreeze Ground', 1, 'main', false, 'stripes'],
    ['Ironvale', 'IRV', 'stripes', '#6b2fa3', '#6b2fa3', '#ffffff', '#00c2c7', '#ffffff', 81, '5-3-2', 'counter', 0, 'The Smelter', 2, 'all', true, 'wide'],
    ['Duskford', 'DSK', 'stripes', '#22252b', '#22252b', '#22252b', '#ff5fa2', '#c9a227', 86, '4-3-3', 'possession', 2, 'Evenfall Stadium', 3, 'all', true, 'rings'],
    ['Emberley Town', 'EMB', 'sash', '#f07818', '#2b2320', '#f07818', '#7fd0ff', '#2b2320', 76, '4-4-2', 'direct', 2, 'Kiln Lane', 1, 'sides', false, 'checks'],
    ['Saltmere', 'SLT', 'hoops', '#f59ac0', '#2a2f5b', '#f59ac0', '#d7f25c', '#2a2f5b', 74, '5-3-2', 'direct', 0, 'The Salt Pans', 1, 'main', false, 'wide'],
  ]],
  ['Premier Division', 'british', [
    ['Arsenel', 'ARS', 'sleeves', '#dc1420', '#ffffff', '#dc1420', '#2dd36f', '#ffffff', 90, '4-3-3', 'possession', 2, 'Cannon Park', 3, 'all', true, 'checks'],
    ['Aston Vila', 'AVL', 'plain', '#6f1138', '#bbd5f2', '#bbd5f2', '#2dd36f', '#95bfe5', 84, '4-2-3-1', 'counter', 1, 'Vale Lane', 2, 'all', false, 'stripes'],
    ['Bournmouth', 'BOU', 'stripes', '#cf1522', '#17181b', '#17181b', '#7fd0ff', '#17181b', 81, '4-2-3-1', 'direct', 2, 'Pinecliff Park', 1, 'all', false, 'wide'],
    ['Brentfort', 'BRE', 'stripes', '#dd2030', '#17181b', '#17181b', '#f5c518', '#ffffff', 79, '5-3-2', 'direct', 1, 'Honeycomb Park', 1, 'all', true, 'stripes'],
    ['Brightan', 'BHA', 'pins', '#0f50c8', '#0f50c8', '#0f50c8', '#ff7a1a', '#ffffff', 82, '4-2-3-1', 'possession', 2, 'The Pier Stadium', 2, 'sides', true, 'checks'],
    ['Burnly', 'BUR', 'plain', '#6c1d45', '#ffffff', '#ffffff', '#f5c518', '#99d6ea', 74, '4-4-2', 'direct', 0, 'Chimney Moor', 1, 'sides', false, 'stripes'],
    ['Chelsy', 'CHE', 'plain', '#14409f', '#14409f', '#ffffff', '#ff7a1a', '#ffffff', 86, '4-2-3-1', 'possession', 2, 'Bridge Wharf', 2, 'all', false, 'checks'],
    ['Crystal Palase', 'CRY', 'sash', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#f5c518', '#1b48a0', 82, '3-5-2', 'counter', 1, 'Glasshouse Road', 2, 'sides', false, 'wide', '#d3202c'],
    ['Evarton', 'EVE', 'plain', '#0b3fae', '#ffffff', '#0b3fae', '#2dd36f', '#ffffff', 80, '4-2-3-1', 'direct', 1, 'Dockside Arena', 3, 'all', true, 'stripes'],
    ['Fullham', 'FUL', 'plain', '#f4f4f4', '#17181b', '#f4f4f4', '#2dd36f', '#17181b', 80, '4-3-3', 'balanced', 1, 'Brook Cottage', 1, 'all', false, 'checks'],
    ['Leads United', 'LEE', 'plain', '#f6f6f6', '#f6f6f6', '#f6f6f6', '#ff5fa2', '#1d428a', 78, '4-3-3', 'direct', 2, 'Elm Road', 2, 'sides', false, 'wide'],
    ['Liverpol', 'LIV', 'plain', '#c8102e', '#c8102e', '#c8102e', '#f5c518', '#ffffff', 89, '4-3-3', 'balanced', 2, 'Anvil Road', 3, 'all', false, 'stripes'],
    ['Manchestar City', 'MCI', 'plain', '#98c6eb', '#ffffff', '#1c214f', '#ff7a1a', '#1c214f', 90, '4-3-3', 'possession', 2, 'Skyline Stadium', 3, 'all', true, 'rings'],
    ['Manchestar United', 'MUN', 'plain', '#d8141c', '#ffffff', '#17181b', '#2dd36f', '#ffffff', 84, '4-2-3-1', 'counter', 1, 'The Old Mill', 3, 'all', false, 'checks'],
    ['Newcastel United', 'NEW', 'stripes', '#1b1c20', '#1b1c20', '#1b1c20', '#2dd36f', '#ffffff', 84, '4-3-3', 'counter', 2, 'Kingsmount', 3, 'sides', true, 'wide'],
    ['Notingham Forrest', 'NFO', 'plain', '#d70926', '#ffffff', '#d70926', '#7fd0ff', '#ffffff', 81, '4-2-3-1', 'counter', 0, 'Archers Bank', 2, 'sides', false, 'stripes'],
    ['Sunderlend', 'SUN', 'stripes', '#d9202e', '#17181b', '#17181b', '#f5c518', '#ffffff', 78, '4-4-2', 'direct', 1, 'The Lantern', 2, 'all', true, 'checks'],
    ['Tottenhem', 'TOT', 'plain', '#f5f6f8', '#f5f6f8', '#f5f6f8', '#2dd36f', '#152348', 83, '4-3-3', 'direct', 2, 'High Lane Stadium', 3, 'all', true, 'wide'],
    ['West Hamm', 'WHU', 'sleeves', '#7a263a', '#ffffff', '#7a263a', '#2dd36f', '#8ecae6', 79, '4-3-3', 'counter', 0, 'Foundry Stadium', 3, 'all', true, 'stripes'],
    ['Wolvs', 'WOL', 'plain', '#f7a81b', '#17181b', '#f7a81b', '#9b5cff', '#17181b', 77, '3-5-2', 'counter', 1, 'Packhouse Ground', 2, 'sides', false, 'checks'],
  ]],
  ['Liga Primera', 'spanish', [
    ['Real Madrit', 'RMA', 'plain', '#fafafa', '#fafafa', '#fafafa', '#2dd36f', '#162e32', 91, '4-3-3', 'counter', 1, 'Estadio Castellar', 3, 'all', true, 'checks'],
    ['Barselona', 'BAR', 'stripes', '#143a8c', '#0b1350', '#0b1350', '#2dd36f', '#b0123f', 91, '4-3-3', 'possession', 2, 'Camp Gran', 3, 'main', true, 'rings'],
    ['Atletico Madrit', 'ATM', 'stripes', '#d8202c', '#1f40b0', '#1f40b0', '#f5c518', '#ffffff', 87, '4-4-2', 'counter', 0, 'Estadio Metropol', 3, 'all', true, 'stripes'],
    ['Atletik Bilbau', 'ATH', 'stripes', '#d8202c', '#17181b', '#17181b', '#2dd36f', '#ffffff', 84, '4-2-3-1', 'direct', 2, 'San Telmo', 2, 'all', true, 'checks'],
    ['Vilareal', 'VIL', 'plain', '#ffe51c', '#ffe51c', '#ffe51c', '#9b5cff', '#1d3a8a', 84, '4-4-2', 'counter', 1, 'La Loza', 2, 'all', false, 'wide'],
    ['Real Betiz', 'BET', 'stripes', '#2a9a57', '#17181b', '#2a9a57', '#ff7a1a', '#ffffff', 82, '4-2-3-1', 'possession', 1, 'Estadio Palmera', 3, 'main', false, 'stripes'],
    ['Selta Vigo', 'CEL', 'plain', '#8cc8f4', '#f4efe8', '#8cc8f4', '#ff7a1a', '#b3203a', 80, '3-5-2', 'possession', 1, 'Campo da Ría', 1, 'all', false, 'checks'],
    ['Rayo Vayecano', 'RAY', 'sash', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#2dd36f', '#d8202c', 79, '4-2-3-1', 'direct', 2, 'Campo Valleda', 1, 'sides', false, 'wide'],
    ['Osasunna', 'OSA', 'plain', '#d3172a', '#14194a', '#17181b', '#7fd0ff', '#14194a', 79, '3-5-2', 'direct', 1, 'El Encierro', 2, 'all', true, 'stripes'],
    ['Mayorca', 'MLL', 'half', '#df1f28', '#17181b', '#17181b', '#2dd36f', '#17181b', 78, '4-4-2', 'counter', 0, 'Son Mar', 2, 'main', false, 'checks'],
    ['Real Sosiedad', 'RSO', 'stripes', '#1243b8', '#ffffff', '#ffffff', '#f5c518', '#ffffff', 81, '4-3-3', 'possession', 2, 'Estadio Concha', 2, 'all', true, 'wide'],
    ['Valensia', 'VAL', 'plain', '#f8f8f8', '#17181b', '#17181b', '#ff7a1a', '#17181b', 79, '4-4-2', 'balanced', 1, 'La Mestra', 3, 'sides', false, 'stripes'],
    ['Getaffe', 'GET', 'plain', '#1b40c8', '#1b40c8', '#1b40c8', '#ff5fa2', '#ffffff', 77, '5-3-2', 'direct', 0, 'Coliseo Alba', 1, 'main', true, 'wide'],
    ['Espanyul', 'ESP', 'stripes', '#1c5cc8', '#1c5cc8', '#ffffff', '#2dd36f', '#ffffff', 78, '4-4-2', 'direct', 1, 'Estadio Cornisa', 2, 'all', true, 'checks'],
    ['Alavez', 'ALA', 'stripes', '#1a48c0', '#1a48c0', '#ffffff', '#f5c518', '#ffffff', 77, '4-2-3-1', 'direct', 1, 'Mendizar', 1, 'all', false, 'stripes'],
    ['Jirona', 'GIR', 'stripes', '#dc2430', '#1450d8', '#ffffff', '#7fd0ff', '#ffffff', 78, '4-3-3', 'possession', 1, 'Monteverde', 1, 'main', false, 'checks'],
    ['Sevila', 'SEV', 'plain', '#f9f9f9', '#f9f9f9', '#d01f2e', '#ff7a1a', '#d01f2e', 79, '4-3-3', 'balanced', 1, 'Estadio Nervia', 2, 'main', true, 'stripes'],
    ['Levantay', 'LEV', 'stripes', '#1b2a66', '#1a2050', '#1a2050', '#2dd36f', '#9a1b3a', 75, '5-3-2', 'counter', 0, 'Camp del Mar', 2, 'sides', false, 'wide'],
    ['Elchay', 'ELC', 'band', '#f6f6f6', '#f6f6f6', '#f6f6f6', '#ff7a1a', '#138a4c', 76, '3-5-2', 'possession', 1, 'El Palmeral', 2, 'main', true, 'checks'],
    ['Real Ovyedo', 'OVI', 'plain', '#1a3cc4', '#ffffff', '#1a3cc4', '#f5c518', '#ffffff', 74, '4-2-3-1', 'counter', 0, 'Campo Naranda', 1, 'sides', false, 'stripes'],
  ]],
  // Only in careers: you meet them when you go down, or in the cup.
  ['Second Division', 'british', [
    ['Darby County', 'DER', 'pins', '#f5f5f5', '#17181b', '#f5f5f5', '#2dd36f', '#17181b', 72, '4-2-3-1', 'possession', 1, 'Ram Lane', 2, 'all', true, 'stripes'],
    ['Norwitch City', 'NOR', 'plain', '#ffe91a', '#0f8a42', '#ffe91a', '#9b5cff', '#0f8a42', 71, '4-3-3', 'possession', 2, 'Canary Road', 1, 'all', false, 'checks'],
    ['Middlesbro', 'MID', 'plain', '#d8202c', '#d8202c', '#d8202c', '#7fd0ff', '#ffffff', 71, '4-2-3-1', 'balanced', 2, 'Riverbend Stadium', 2, 'all', true, 'wide'],
    ['Shefield United', 'SHU', 'stripes', '#e0222e', '#17181b', '#e0222e', '#2dd36f', '#ffffff', 72, '3-5-2', 'direct', 1, 'Bramley Lane', 2, 'sides', false, 'stripes'],
    ['Cardif City', 'CAR', 'plain', '#1b48c8', '#ffffff', '#1b48c8', '#f5c518', '#ffffff', 67, '4-4-2', 'direct', 0, 'The Bluebell', 2, 'all', true, 'checks'],
    ['Swansey City', 'SWA', 'plain', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#ff7a1a', '#17181b', 68, '4-3-3', 'possession', 1, 'Lakeside Park', 1, 'all', true, 'wide'],
    ['Stoke Citty', 'STK', 'stripes', '#d8232f', '#ffffff', '#d8232f', '#2dd36f', '#ffffff', 68, '4-4-2', 'direct', 1, 'The Pottery', 2, 'sides', true, 'stripes'],
    ['Hul City', 'HUL', 'stripes', '#f2901c', '#ffffff', '#17181b', '#7fd0ff', '#17181b', 66, '4-2-3-1', 'counter', 0, 'Harbour Oval', 1, 'all', true, 'checks'],
    ['Coventri City', 'COV', 'stripes', '#5aaee0', '#1a2140', '#5aaee0', '#ff7a1a', '#ffffff', 70, '4-2-3-1', 'balanced', 2, 'Three Spires Park', 2, 'all', true, 'stripes'],
    ['Blackbern Rovers', 'BLB', 'half', '#1f84d8', '#1f84d8', '#1f84d8', '#f5c518', '#ffffff', 66, '4-3-3', 'counter', 1, 'Mill End', 2, 'sides', false, 'wide'],
    ['Prestun', 'PNE', 'plain', '#f4f4f4', '#14194a', '#f4f4f4', '#2dd36f', '#14194a', 65, '5-3-2', 'direct', 0, 'Deepmoor', 1, 'all', false, 'checks'],
    ['Watferd', 'WAT', 'pins', '#fdec1a', '#d8202c', '#d8202c', '#9b5cff', '#d8202c', 64, '4-4-2', 'counter', 1, 'Rookery Road', 1, 'main', false, 'stripes'],
  ]],
  ['Liga Segunda', 'spanish', [
    ['Real Zaragosa', 'ZAR', 'plain', '#f6f6f6', '#1a3cb8', '#f6f6f6', '#2dd36f', '#1a3cb8', 71, '4-2-3-1', 'possession', 1, 'La Ribera', 2, 'main', false, 'stripes'],
    ['Sporting Jijon', 'SPG', 'stripes', '#d8202c', '#ffffff', '#d8202c', '#7fd0ff', '#ffffff', 70, '4-4-2', 'direct', 1, 'El Molinar', 2, 'sides', false, 'checks'],
    ['Málagga', 'MAL', 'stripes', '#8ab8ec', '#123f98', '#ffffff', '#ff7a1a', '#ffffff', 72, '4-3-3', 'balanced', 2, 'La Rosal', 2, 'all', true, 'wide'],
    ['Las Palmaz', 'LPA', 'band', '#ffe91c', '#1838c0', '#1838c0', '#2dd36f', '#1838c0', 71, '4-3-3', 'possession', 2, 'Estadio Canaria', 2, 'main', true, 'stripes'],
    ['Tenerif', 'TEN', 'plain', '#f7f7f7', '#1a3cb8', '#f7f7f7', '#f5c518', '#1a3cb8', 66, '4-4-2', 'counter', 0, 'Campo del Teide', 1, 'main', false, 'checks'],
    ['Cádis', 'CAD', 'plain', '#ffee1c', '#1a3cc8', '#ffee1c', '#ff5fa2', '#1a3cc8', 68, '4-2-3-1', 'counter', 0, 'La Bahía', 1, 'sides', true, 'wide'],
    ['Granadda', 'GRA', 'hoops', '#dc1c2c', '#1a34c0', '#ffffff', '#f5c518', '#ffffff', 70, '4-3-3', 'direct', 1, 'Los Jardines', 1, 'main', true, 'stripes'],
    ['Eybar', 'EIB', 'stripes', '#1f2c58', '#192030', '#192030', '#ff7a1a', '#82163a', 68, '4-2-3-1', 'direct', 2, 'Campo Ipura', 1, 'all', false, 'checks'],
    ['Uesca', 'HUE', 'stripes', '#17406e', '#14306a', '#a5173a', '#2dd36f', '#a5173a', 65, '5-3-2', 'direct', 1, 'El Alcor', 1, 'sides', false, 'wide'],
    ['Almeriya', 'ALM', 'stripes', '#dc1c28', '#dc1c28', '#ffffff', '#7fd0ff', '#ffffff', 70, '4-4-2', 'possession', 1, 'Campo del Sol', 1, 'main', true, 'stripes'],
    ['Real Valladolit', 'VLL', 'stripes', '#86509c', '#ffffff', '#ffffff', '#f5c518', '#ffffff', 69, '4-4-2', 'balanced', 1, 'Estadio Pisuera', 2, 'main', true, 'checks'],
    ['Córdova', 'COR', 'stripes', '#0f8048', '#ffffff', '#ffffff', '#ff7a1a', '#ffffff', 64, '3-5-2', 'counter', 0, 'El Arcán', 1, 'main', false, 'wide'],
  ]],
];

/** What they change into when the shirts are too alike: pattern, shirt, shorts, socks, trim, and the other colour of a sash. */
const AWAY = {
  ARS: ['plain', '#14225c', '#14225c', '#14225c', '#e0b23c'], AVL: ['plain', '#17181b', '#17181b', '#17181b', '#d9a441'], BOU: ['plain', '#8f82d8', '#6355b8', '#6355b8', '#ffffff'],
  BRE: ['pins', '#15205e', '#15205e', '#15205e', '#ffffff'], BHA: ['plain', '#f7f7f7', '#f7f7f7', '#0f50c8', '#0f50c8'], BUR: ['plain', '#f3e9d3', '#43102a', '#f3e9d3', '#6c1d45'],
  CHE: ['plain', '#17181b', '#17181b', '#f0d104', '#f0d104'], CRY: ['plain', '#17181b', '#17181b', '#17181b', '#d3202c'], EVE: ['pins', '#f7f7f7', '#14194a', '#f7f7f7', '#14194a'],
  FUL: ['hoops', '#d3202c', '#d3202c', '#d3202c', '#17181b'], LEE: ['plain', '#ffe01c', '#14194a', '#ffe01c', '#14194a'], LIV: ['plain', '#f7f7f7', '#c8102e', '#f7f7f7', '#c8102e'],
  MCI: ['plain', '#17181b', '#17181b', '#fccd10', '#e3bd3a'], MUN: ['plain', '#1a35c8', '#1a35c8', '#1a35c8', '#ffffff'], NEW: ['plain', '#152640', '#0c192c', '#0c192c', '#8fc9e8'],
  NFO: ['plain', '#0f3a2c', '#0f3a2c', '#0f3a2c', '#ffffff'], SUN: ['plain', '#ff9fbf', '#ff9fbf', '#ff9fbf', '#17181b'], TOT: ['plain', '#1a1f4a', '#17181b', '#17181b', '#f08a2c'],
  WOL: ['pins', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#17181b'], RMA: ['plain', '#162e32', '#162e32', '#162e32', '#e8dcc0'], BAR: ['plain', '#17181b', '#6a2bc0', '#17181b', '#b07cf5'],
  ATM: ['plain', '#17181b', '#17181b', '#17181b', '#c8e04a'], ATH: ['plain', '#17181b', '#d8202c', '#d8202c', '#f03038'], VIL: ['sleeves', '#cbcbcb', '#cbcbcb', '#cbcbcb', '#1880ff'],
  BET: ['plain', '#005c29', '#005c29', '#005c29', '#ffffff'], CEL: ['plain', '#13213c', '#13213c', '#13213c', '#e8506a'], RAY: ['sash', '#d8202c', '#d8202c', '#d8202c', '#ffffff'],
  OSA: ['plain', '#f0efeb', '#f0efeb', '#f0efeb', '#14264f'], MLL: ['plain', '#17181b', '#17181b', '#17181b', '#c8a45c'], RSO: ['plain', '#17181b', '#17181b', '#17181b', '#ffffff'],
  VAL: ['plain', '#0c4a62', '#0c4a62', '#0c4a62', '#ff8a1a'], GET: ['plain', '#7b0f22', '#7b0f22', '#7b0f22', '#ffffff'], ESP: ['plain', '#d8202c', '#d8202c', '#d8202c', '#ffffff'],
  ALA: ['plain', '#17181b', '#17181b', '#17181b', '#f0b8c4'], GIR: ['plain', '#17181b', '#17181b', '#17181b', '#f04048'], SEV: ['plain', '#d01f2e', '#d01f2e', '#d01f2e', '#ffffff'],
  LEV: ['stripes', '#f4f4f4', '#f4f4f4', '#f4f4f4', '#17181b'], ELC: ['plain', '#5f1cb4', '#5f1cb4', '#5f1cb4', '#ffffff'], OVI: ['band', '#d4d4d4', '#d4d4d4', '#d4d4d4', '#1a3cc4'],
  NOR: ['pins', '#17181b', '#17181b', '#17181b', '#ffffff'], MID: ['plain', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#1b2a5a'], SHU: ['plain', '#f7f7f7', '#f7f7f7', '#17181b', '#17181b'],
  CAR: ['plain', '#fbefd3', '#1b48c8', '#fbefd3', '#1b48c8'], STK: ['plain', '#65785f', '#5e5e5e', '#5e5e5e', '#ecdcb4'], HUL: ['plain', '#f7f7f7', '#17181b', '#f7f7f7', '#f2901c'],
  COV: ['plain', '#f5f3f1', '#f5f3f1', '#f5f3f1', '#f08a2c'], BLB: ['plain', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#d3202c'], PNE: ['plain', '#1238b0', '#ffffff', '#1238b0', '#f5d04a'],
  WAT: ['sash', '#17181b', '#17181b', '#17181b', '#fdec1a', '#d8202c'], ZAR: ['pins', '#17181b', '#e0202c', '#fff01c', '#ffe01c'], SPG: ['plain', '#17181b', '#17181b', '#17181b', '#ffffff'],
  MAL: ['sleeves', '#e07474', '#e8dcd8', '#e8dcd8', '#e8dcd8'], LPA: ['band', '#1838c0', '#ffe91c', '#ffe91c', '#ffe91c'], TEN: ['plain', '#882321', '#882321', '#882321', '#ffffff'],
  CAD: ['stripes', '#17181b', '#17181b', '#17181b', '#ff8a1a'], GRA: ['plain', '#14195a', '#14195a', '#14195a', '#f07838'], EIB: ['sash', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#d8202c'],
  HUE: ['plain', '#f7f7f7', '#f7f7f7', '#f7f7f7', '#a5173a'], ALM: ['plain', '#d8e8f7', '#d8e8f7', '#d8e8f7', '#1a202a'], VLL: ['stripes', '#17181b', '#17181b', '#17181b', '#86509c'],
  COR: ['plain', '#1e3350', '#1e3350', '#1e3350', '#a8c8e8'],
};
const change = ([pattern, shirt, shorts, socks, trim, trim2 = null]) => ({ pattern, shirt, shorts, socks, trim, trim2, art: null });
export const CLUBS = LEAGUE_CLUBS.flatMap(([, , rows], league) => rows.map((r) => {
  const [name, short, pattern, shirt, shorts, socks, gk, trim, rating, formation, buildup, press, ground, tiers, roof, bowl, mow, trim2 = null] = r;
  return { name, short, pattern, shirt, shorts, socks, gk, trim, trim2, change: AWAY[short] ? change(AWAY[short]) : null, rating, league, plan: { formation, buildup, press }, ground: { name: ground, tiers, roof, bowl, mow } };
}));
CLUBS.forEach((c, i) => { c.id = i; });
/** { name, clubs }: clubs are places in CLUBS. */
export const LEAGUES = LEAGUE_CLUBS.map(([name], i) => ({ name, clubs: CLUBS.filter((c) => c.league === i).map((c) => c.id) }));

/** The clubs everybody can pick or draw: not those of the second divisions. */
export const isCasual = (club) => CLUBS[club]?.league < 3;
/** The order leagues are offered in (places in LEAGUES). */
export const LEAGUE_ORDER = [1, 2, 0];

// ------------------------------------------------------------------- kits
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const apart = (a, b) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const near = (a, b) => apart(a, b) < 125;
/** The colours you see from far off: one, or both on a shirt that is half and half. */
const seen = (c) => (['stripes', 'hoops', 'half'].includes(c.pattern) ? [c.shirt, c.trim] : [c.shirt]);
export const clash = (a, b) => seen(a).some((x) => seen(b).some((y) => near(x, y)));
const CHANGE = [['#f4f4f4', '#17181b'], ['#17181b', '#f4f4f4'], ['#ffd21f', '#17181b'], ['#7fc4f0', '#152348'], ['#e2572b', '#17181b']];
const KEEPERS = ['#2dd36f', '#ff7a1a', '#f5c518', '#9b5cff', '#ff5fa2', '#00c2c7'];

/** A club's own colours, for all but its kit: the ones you picked, else those of the shirt it wears. */
export const mainColour = (club) => club.main || club.shirt, secondColour = (club) => club.accent || club.trim;

/**
 * What two clubs wear against each other: the visitors change if the shirts are
 * too alike, into the away kit you gave them (customs.js) or their own, if it will do.
 */
export function kits(home, away) {
  let there = away;
  const own = [away.away, away.change].find((k) => k && !clash(home, k));
  if (clash(home, away) && own) there = { ...away, ...own };
  else if (clash(home, away)) {
    const [shirt, trim] = [[away.trim, away.shirt], ...CHANGE].find(([s]) => !clash(home, { shirt: s }) && !near(s, away.shirt)) || CHANGE.find(([s]) => !clash(home, { shirt: s }));
    there = { ...away, pattern: 'plain', shirt, trim, trim2: null, shorts: shirt, socks: shirt, art: null };
  }
  // Keepers stand out from both teams and from each other.
  const worn = [...seen(home), ...seen(there)];
  return [home, there].map((c) => {
    const room = (k) => Math.min(...worn.map((w) => apart(w, k)));
    const gk = room(c.gk) >= 125 ? c.gk : KEEPERS.reduce((a, b) => (room(b) > room(a) ? b : a));
    worn.push(gk);
    return gk === c.gk ? c : { ...c, gk, gkArt: null };
  });
}

export const SHIRT_NUMBERS = [1, 3, 4, 5, 2, 8, 6, 10, 11, 9, 7];
/** Who sits on the bench: position and number. */
export const BENCH = [['GK', 12], ['CB', 13], ['LB', 14], ['CDM', 15], ['CM', 16], ['RW', 17], ['ST', 18]];
export const CAGE_BENCH = [['CB', 13], ['CM', 16], ['ST', 18]];
export const SQUAD_NUMBERS = [...SHIRT_NUMBERS, ...BENCH.map(([, n]) => n)];
/** Where everyone in the squad plays, in the same order. */
export const NATURAL = ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CDM', 'CM', 'LW', 'ST', 'RW', ...BENCH.map(([pos]) => pos)];
const sort = (squad) => (NATURAL[squad] === 'GK' ? 'GK' : /B$/.test(NATURAL[squad]) ? 'DEF' : /M$/.test(NATURAL[squad]) ? 'MID' : 'FWD');
/**
 * The five for the cage and their bench, as places in the squad. Your 99
 * players always come along: in their own place, or in another one that is
 * free of 99 players, and whoever makes way for them sits on the bench.
 */
export function cageSquad(stars = []) {
  const five = [1, 4, 8, 7, 9].map((n) => SHIRT_NUMBERS.indexOf(n)), slots = five.map(sort), bench = CAGE_BENCH.map(([, n]) => SQUAD_NUMBERS.indexOf(n));
  const left = stars.filter((s) => !five.includes(s));
  for (const own of [true, false]) for (const s of [...left]) {
    const i = five.findIndex((q, at) => !stars.includes(q) && (own || slots[at] === 'GK' || sort(s) === 'GK' ? slots[at] === sort(s) : true));
    if (i < 0) continue;
    left.splice(left.indexOf(s), 1);
    if (bench.includes(s)) bench.splice(bench.indexOf(s), 1);
    bench.push(five[i]); five[i] = s;
  }
  for (const s of left) if (!bench.includes(s)) bench.push(s);
  return { five, bench: bench.map((s) => [NATURAL[s], SQUAD_NUMBERS[s]]) };
}

// Names by league: British, Spanish, or both. [initials, surnames]
const BRITISH = ['ABCDEFGHIJKLMNORSTW', ['Abbott', 'Ainsworth', 'Ashdown', 'Barlow', 'Bexley', 'Birtles', 'Braithwaite', 'Calloway', 'Cartwright', 'Chadwick', 'Copeland', 'Crompton', 'Dalton', 'Draycott', 'Dunmore', 'Eastwood', 'Ellery', 'Farnham', 'Fenwick', 'Garside', 'Gilchrist', 'Greenhalgh', 'Hadley', 'Hargreave', 'Haworth', 'Hollis', 'Ingham', 'Jessop', 'Kershaw', 'Kirkby', 'Langley', 'Lennox', 'Lockwood', 'Macrae', 'Marlow', 'Merrick', 'Nesbitt', 'Norcott', 'Oakes', 'Ormerod', 'Penhale', 'Pickering', 'Prescott', 'Quigley', 'Radley', 'Rowntree', 'Selby', 'Sheldon', 'Standish', 'Thorne', 'Tranter', 'Tully', 'Upton', 'Wainwright', 'Wetherby', 'Whitlock', 'Winslow', 'Wyndham', 'Yardley']];
const SPANISH = ['ABCDEFGHIJLMNOPRSTV', ['Aldana', 'Arrieta', 'Baeza', 'Barrientos', 'Bermejo', 'Calderón', 'Cebrián', 'Cifuentes', 'Cordero', 'Domenech', 'Echarri', 'Escudero', 'Espinar', 'Figueroa', 'Fuentes', 'Galarza', 'Garrido', 'Guijarro', 'Herrero', 'Hinojosa', 'Ibarra', 'Iturbe', 'Jurado', 'Lafuente', 'Larrea', 'Ledesma', 'Lozano', 'Maldonado', 'Manrique', 'Marquina', 'Miralles', 'Montalbán', 'Narváez', 'Noguera', 'Ochando', 'Olmedo', 'Orellana', 'Palomares', 'Pastrana', 'Peñalver', 'Quesada', 'Quiroga', 'Requena', 'Rincón', 'Robledo', 'Salcedo', 'Santolaya', 'Sotelo', 'Tejada', 'Tordesillas', 'Ugarte', 'Urrutia', 'Valdemoro', 'Valdivia', 'Vidaurre', 'Yáñez', 'Zabala', 'Zurita']];
const NAMES = { british: [BRITISH], spanish: [SPANISH], mixed: [BRITISH, SPANISH] };

export function makeName(rng, from = 'mixed') {
  const any = (list) => list[Math.floor(rng() * list.length)];
  const [initials, last] = any(NAMES[from]);
  return `${any(initials)}. ${any(last)}`;
}

/** A club's names, in SQUAD_NUMBERS order (the first eleven start): the same players every match. */
export function squadNames(clubIndex, known = peopleOf(clubIndex)) {
  const rng = makeRng((clubIndex + 1) * 7919), from = LEAGUE_CLUBS[CLUBS[clubIndex].league][1];
  for (let i = 0; i < 8; i++) rng(); // small seeds start off alike
  const names = new Map(); // by surname: no two alike in a club
  while (names.size < SQUAD_NUMBERS.length) { const name = makeName(rng, from), last = name.slice(3); if (!names.has(last)) names.set(last, name); }
  const own = CLUBS[clubIndex].players; // names you gave (customs.js); known: those that belong there
  return [...names.values()].map((name, i) => own?.[i]?.name || known?.[i].name || name);
}
/** The numbers on a club's shirts, in the same order. Whoever had a number you gave to somebody else gets theirs. */
export function squadNumbers(clubIndex) {
  const list = [...SQUAD_NUMBERS];
  for (const [i, { number }] of Object.entries(CLUBS[clubIndex]?.players || {})) {
    if (!number) continue;
    const other = list.indexOf(number);
    if (other >= 0) list[other] = list[i];
    list[i] = number;
  }
  return list;
}

// The most each position has in everything: what a player at the best clubs has.
// At other clubs it is less, going by their rating.
const KEYS = ['pace', 'shot', 'pass', 'curl', 'dribble', 'control', 'defend', 'stamina'];
const wide = { back: [90, 89, 95, 93, 92, 94, 92, 98], mid: [94, 95, 98, 95, 97, 96, 88, 98], wing: [99, 97, 97, 99, 99, 98, 84, 97] };
const SKILLS = {
  GK: [62, 45, 64, 42, 51, 50, 82, 65],
  CB: [89, 90, 94, 92, 91, 93, 95, 95], LB: wide.back, RB: wide.back,
  CDM: [92, 92, 98, 91, 93, 95, 94, 98], CM: [93, 94, 99, 94, 92, 97, 90, 99], CAM: [96, 98, 98, 96, 96, 99, 86, 97],
  LM: wide.mid, RM: wide.mid, LW: wide.wing, RW: wide.wing,
  ST: [98, 99, 95, 98, 95, 97, 80, 97],
};
const TOP = 0.82 + (Math.max(...CLUBS.map((c) => c.rating)) - 80) / 100; // the `quality` those numbers are for
/** quality: the club's level, 0.82 for a rating of 80. */
export function makeAttrs(position, rng, quality = 0.82) {
  const make = (v, luck) => Math.max(0.3, Math.min(v, (v * quality) / TOP + (luck - 0.5) * 0.04)); // little luck, or it would shuffle the positions
  const base = Object.fromEntries(KEYS.map((k, i) => [k, SKILLS[position][i] / 100])), a = {};
  for (const k of ['pace', 'shot', 'pass', 'dribble', 'defend']) a[k] = make(base[k], rng());
  // The luck of these comes from the others, not the dice.
  a.stamina = make(base.stamina, (a.pace * 7919 + a.defend * 6007) % 1);
  a.control = make(base.control, (a.shot * 7919 + a.pass * 6007) % 1);
  a.curl = make(base.curl, (a.dribble * 7919 + a.pass * 6007) % 1);
  a.keeper = position === 'GK' ? make(0.99, rng()) : 0.1;
  if (position === 'ST') a.pace = base.pace; // strikers are this fast at every club
  return a;
}
/** One number for how good someone is in a position, 0..1: what matters there counts most. */
export function overall(attrs, position) {
  if (position === 'GK') return attrs.rate ?? attrs.keeper;
  let sum = 0, all = 0;
  for (const k of ['pace', 'shot', 'pass', 'dribble', 'defend']) { const w = SKILLS[position][KEYS.indexOf(k)] ** 4; sum += attrs[k] * w; all += w; }
  return (sum / all) ** 1.5; // spread out: most are near the top at what their position is about
}
/** Someone with a rating of their own (a career): what they can do so that their overall comes out at it. */
export function ratedAttrs(position, rating, seed) {
  const rng = makeRng(seed);
  for (let i = 0; i < 8; i++) rng();
  const a = makeAttrs(position, rng, TOP), keeper = position === 'GK', k = keeper ? 0.55 + rating / 250 : (rating / 100 / overall(a, position)) ** (1 / 1.5);
  for (const key of KEYS) a[key] = Math.max(0.3, Math.min(0.99, a[key] * k));
  if (keeper) Object.assign(a, { rate: rating / 100, keeper: Math.min(0.97, 0.45 + rating / 200) }); // hands enough to hold their own at any club
  return a;
}
/** A club's overall as you would play with them, like the number on a player's card: the average of its first eleven. */
export function teamOverall(club) {
  const eleven = ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
  return Math.round(eleven.reduce((sum, at) => sum + overall(typicalAttrs(at, CLUBS[club]), at), 0) / eleven.length * 100);
}
/** The typical player of a club in a position, for the settings screen. */
export const typicalAttrs = (position, club) => makeAttrs(position, () => 0.5, 0.82 + (club.rating - 80) / 100);
