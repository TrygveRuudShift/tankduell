/** Colours, light and mood for every world. All hex values are sRGB. */
import type { ThemeId } from '../sim/types.ts';

export type TurfKind = 'grass' | 'sand' | 'snow' | 'ash' | 'dust' | 'icing' | 'leaves' | 'grid';
export type LiquidKind = 'water' | 'lava' | 'syrup' | 'void' | 'neon';
export type WeatherKind = 'pollen' | 'dust' | 'snow' | 'embers' | 'stars' | 'sprinkles' | 'leaves' | 'rain';

export interface Theme {
  id: ThemeId;
  sky: [string, string, string];
  sun: { dir: [number, number, number]; color: string; power: number; glow: number };
  hemi: { sky: string; ground: string; power: number };
  fog: { color: string; near: number; far: number };
  /** Front-face layers: topsoil, middle, deep, stones, and the exposed crater rim. */
  soil: { top: string; mid: string; deep: string; stone: string; rim: string };
  rock: string;
  turf: { kind: TurfKind; color: string; tip: string; edge: string; blades: number };
  liquid: { kind: LiquidKind; shallow: string; deep: string; foam: string };
  ridges: [string, string, string];
  ridgeShape: 'rolling' | 'mesa' | 'alps' | 'volcano' | 'crater' | 'scoops' | 'city';
  clouds: { count: number; color: string; shade: string };
  weather: WeatherKind;
  grade: { sat: number; contrast: number; tint: string; vignette: number; bloom: number };
  decor: [string, number][];
  night?: boolean;
}

export const THEMES: Record<ThemeId, Theme> = {
  meadow: {
    id: 'meadow', sky: ['#2b87e6', '#76c4f6', '#eef2dc'],
    sun: { dir: [-0.45, 0.72, 0.84], color: '#fff2d6', power: 3.5, glow: 0.7 }, hemi: { sky: '#bfe3ff', ground: '#8a9a55', power: 1.25 },
    fog: { color: '#bee2ee', near: 190, far: 620 },
    soil: { top: '#9c6a42', mid: '#c48a56', deep: '#8d6146', stone: '#e6d6ba', rim: '#8d5e3b' }, rock: '#8d9298',
    turf: { kind: 'grass', color: '#6cba36', tip: '#b9e354', edge: '#4c9428', blades: 1 },
    liquid: { kind: 'water', shallow: '#4fd0d6', deep: '#1a77b8', foam: '#ffffff' },
    ridges: ['#86c25c', '#80bd9c', '#8abfd2'], ridgeShape: 'rolling', clouds: { count: 10, color: '#ffffff', shade: '#b9d3ea' },
    weather: 'pollen', grade: { sat: 1.12, contrast: 1.022, tint: '#fffcf6', vignette: 0.14, bloom: 0.55 },
    decor: [['oak', 4], ['bush', 5], ['flower', 9], ['rock', 3], ['mushroom', 3], ['fence', 2], ['stump', 1]],
  },
  canyon: {
    id: 'canyon', sky: ['#3f9bdc', '#a5d8e8', '#ffecca'],
    sun: { dir: [-0.52, 0.64, 0.84], color: '#ffe8c0', power: 3.6, glow: 0.9 }, hemi: { sky: '#cfe4f2', ground: '#c67a45', power: 1.1 },
    fog: { color: '#f6d6ae', near: 180, far: 620 },
    soil: { top: '#d98550', mid: '#eba468', deep: '#c26a45', stone: '#ffdcae', rim: '#c4703f' }, rock: '#b3664a',
    turf: { kind: 'sand', color: '#efbd74', tip: '#ffe0a0', edge: '#d3924e', blades: 0.12 },
    liquid: { kind: 'water', shallow: '#59cfb8', deep: '#1f7f8c', foam: '#fff6e2' },
    ridges: ['#e6a06c', '#ecb48e', '#f4cfb0'], ridgeShape: 'mesa', clouds: { count: 5, color: '#fff7ea', shade: '#e8c4a2' },
    weather: 'dust', grade: { sat: 1.1, contrast: 1.028, tint: '#fff9ef', vignette: 0.15, bloom: 0.55 },
    decor: [['cactus', 6], ['rock', 5], ['tumble', 3], ['skull', 1], ['drybush', 4], ['sign', 1]],
  },
  fjord: {
    id: 'fjord', sky: ['#4c8fd2', '#a9d2ee', '#fbeeea'],
    sun: { dir: [-0.5, 0.62, 0.84], color: '#ffeede', power: 3.2, glow: 0.6 }, hemi: { sky: '#cfe6ff', ground: '#8fa5bd', power: 1.45 },
    fog: { color: '#d8e6f2', near: 170, far: 560 },
    soil: { top: '#7a8aa2', mid: '#96a6bc', deep: '#66768f', stone: '#d2dfeb', rim: '#6d7d94' }, rock: '#6f7f93',
    turf: { kind: 'snow', color: '#f4f9ff', tip: '#ffffff', edge: '#bcd3ea', blades: 0.1 },
    liquid: { kind: 'water', shallow: '#3f9db4', deep: '#123f66', foam: '#ffffff' },
    ridges: ['#dfeaf5', '#93abc8', '#b4c8dd'], ridgeShape: 'alps', clouds: { count: 7, color: '#ffffff', shade: '#b5c6dc' },
    weather: 'snow', grade: { sat: 1.05, contrast: 1.022, tint: '#f9fbff', vignette: 0.15, bloom: 0.5 },
    decor: [['pine', 8], ['rock', 4], ['snowman', 1], ['cabin', 1], ['icespike', 3]],
  },
  cinder: {
    id: 'cinder', sky: ['#241a2e', '#6b2f3a', '#f0763a'],
    sun: { dir: [-0.5, 0.66, 0.84], color: '#ffcfae', power: 3.1, glow: 0.8 }, hemi: { sky: '#9a6a86', ground: '#ff6a2a', power: 1.35 },
    fog: { color: '#a8503e', near: 160, far: 520 },
    soil: { top: '#5f4b52', mid: '#77605f', deep: '#4b3a45', stone: '#a98a7c', rim: '#6a4f50' }, rock: '#4a4650',
    turf: { kind: 'ash', color: '#7f7076', tip: '#b2a0a2', edge: '#5a4b52', blades: 0.08 },
    liquid: { kind: 'lava', shallow: '#ffb02a', deep: '#e0360c', foam: '#fff0a0' },
    ridges: ['#4a2b36', '#6d3539', '#974638'], ridgeShape: 'volcano', clouds: { count: 6, color: '#7b5260', shade: '#4a2c3a' },
    weather: 'embers', grade: { sat: 1.1, contrast: 1.044, tint: '#fff6f1', vignette: 0.21, bloom: 0.95 },
    decor: [['deadtree', 5], ['rock', 6], ['obsidian', 5], ['vent', 2], ['bones', 1]],
  },
  lunar: {
    id: 'lunar', sky: ['#05060f', '#0d1230', '#2a2a5c'],
    sun: { dir: [-0.6, 0.62, 0.8], color: '#f3f1ff', power: 3.7, glow: 0.5 }, hemi: { sky: '#5a66b8', ground: '#4a4a6a', power: 1.0 },
    fog: { color: '#23254c', near: 220, far: 700 },
    soil: { top: '#8c8da3', mid: '#a3a3b8', deep: '#6a6a84', stone: '#cfcfe0', rim: '#77788f' }, rock: '#7a7b95',
    turf: { kind: 'dust', color: '#c9c9dc', tip: '#ececfa', edge: '#9a9ab4', blades: 0 },
    liquid: { kind: 'void', shallow: '#7a5cff', deep: '#170b3c', foam: '#d6c8ff' },
    ridges: ['#5d5e7e', '#474868', '#343556'], ridgeShape: 'crater', clouds: { count: 0, color: '#ffffff', shade: '#888888' },
    weather: 'stars', grade: { sat: 1.05, contrast: 1.055, tint: '#f7f8ff', vignette: 0.21, bloom: 0.8 },
    decor: [['moonrock', 7], ['crystal', 5], ['flag', 1], ['lander', 1], ['antenna', 2]], night: true,
  },
  candy: {
    id: 'candy', sky: ['#7a8cf0', '#f3b2e2', '#fff0d8'],
    sun: { dir: [-0.45, 0.74, 0.84], color: '#fff6ea', power: 3.1, glow: 0.7 }, hemi: { sky: '#ffd6f4', ground: '#ffb6c8', power: 1.5 },
    fog: { color: '#ffdcec', near: 190, far: 600 },
    soil: { top: '#a5614b', mid: '#e0a878', deep: '#8d5348', stone: '#fff3e2', rim: '#965644' }, rock: '#ff9fc0',
    turf: { kind: 'icing', color: '#ffd0e4', tip: '#ffffff', edge: '#f59ac2', blades: 0.12 },
    liquid: { kind: 'syrup', shallow: '#ff8fc6', deep: '#c8488c', foam: '#fff0fa' },
    ridges: ['#f7a8d0', '#c9b0f0', '#a9d0f6'], ridgeShape: 'scoops', clouds: { count: 11, color: '#fff4fb', shade: '#f3b6da' },
    weather: 'sprinkles', grade: { sat: 1.12, contrast: 1.000, tint: '#fffbfd', vignette: 0.11, bloom: 0.6 },
    decor: [['lollipop', 6], ['candycane', 5], ['gumdrop', 7], ['cupcake', 2], ['jelly', 3]],
  },
  autumn: {
    id: 'autumn', sky: ['#3f8fd0', '#a9d3e6', '#ffe9c4'],
    sun: { dir: [-0.6, 0.58, 0.84], color: '#ffdcae', power: 3.6, glow: 1.0 }, hemi: { sky: '#dcecf6', ground: '#a8743e', power: 1.2 },
    fog: { color: '#f0dcc0', near: 190, far: 640 },
    soil: { top: '#80573c', mid: '#a67a53', deep: '#6c4d3a', stone: '#d3bb9a', rim: '#74503a' }, rock: '#80766c',
    turf: { kind: 'leaves', color: '#c98a2e', tip: '#f3c04a', edge: '#96601f', blades: 0.8 },
    liquid: { kind: 'water', shallow: '#5fa6a0', deep: '#27566a', foam: '#fff6e6' },
    ridges: ['#d99a3c', '#c98a6a', '#b9b3b8'], ridgeShape: 'rolling', clouds: { count: 8, color: '#fffaf0', shade: '#d8c2c0' },
    weather: 'leaves', grade: { sat: 1.12, contrast: 1.028, tint: '#fffaf2', vignette: 0.15, bloom: 0.55 },
    decor: [['maple', 7], ['pumpkin', 4], ['mushroom', 5], ['rock', 3], ['stump', 2], ['fence', 2], ['haybale', 2]],
  },
  neon: {
    id: 'neon', sky: ['#0a0720', '#2a1150', '#ff4fa0'],
    sun: { dir: [-0.46, 0.66, 0.84], color: '#d6c6ff', power: 2.7, glow: 0.5 }, hemi: { sky: '#7a6cff', ground: '#ff3fa0', power: 1.35 },
    fog: { color: '#5a2170', near: 170, far: 560 },
    soil: { top: '#454178', mid: '#545090', deep: '#332f60', stone: '#8883cf', rim: '#5a559c' }, rock: '#4c4a80',
    turf: { kind: 'grid', color: '#22d3ee', tip: '#a5f3fc', edge: '#0e7490', blades: 0 },
    liquid: { kind: 'neon', shallow: '#ff3fa0', deep: '#2a0f5a', foam: '#ffd0f0' },
    ridges: ['#2c1f5e', '#40256e', '#5c2c80'], ridgeShape: 'city', clouds: { count: 4, color: '#6a3f9a', shade: '#3a2070' },
    weather: 'rain', grade: { sat: 1.15, contrast: 1.044, tint: '#fbf7ff', vignette: 0.21, bloom: 1.05 },
    decor: [['streetlamp', 4], ['vending', 2], ['aircon', 4], ['sign2', 3], ['palm', 3]], night: true,
  },
};
