export type DeviceTarget = "Phone" | "Desktop";

export type WallpaperPack = {
  slug: string;
  name: string;
  eyebrow: string;
  description: string;
  priceUsd: number;
  art: string;
  colors: string[];
  devices: DeviceTarget[];
  included: string[];
  theme: string;
  category: "Warm" | "Cool" | "Nature" | "Minimal";
};

export const packs: WallpaperPack[] = [
  {
    slug: "sunroom",
    name: "Sunroom Studies",
    eyebrow: "01 / Warm light",
    description: "A small collection of soft horizons, long shadows, and late-afternoon color.",
    priceUsd: 9,
    art: "/art/sunroom.svg",
    colors: ["#ed9d70", "#e9cb9c", "#394952"],
    devices: ["Phone", "Desktop"],
    included: ["4 phone wallpapers", "4 desktop wallpapers", "Personal-use license"],
    theme: "warm",
    category: "Warm",
  },
  {
    slug: "blue-hour",
    name: "Blue Hour",
    eyebrow: "02 / Afterglow",
    description: "Deep blue forms and a little electric light for screens that stay up late.",
    priceUsd: 11,
    art: "/art/blue-hour.svg",
    colors: ["#17284b", "#6b76d8", "#b3a7ef"],
    devices: ["Phone", "Desktop"],
    included: ["5 phone wallpapers", "5 desktop wallpapers", "Personal-use license"],
    theme: "blue",
    category: "Cool",
  },
  {
    slug: "soft-focus",
    name: "Soft Focus",
    eyebrow: "03 / Quiet shapes",
    description: "Calm, tactile shapes designed to give your icons a little breathing room.",
    priceUsd: 8,
    art: "/art/soft-focus.svg",
    colors: ["#d6d4c9", "#a3b2a2", "#657c76"],
    devices: ["Phone", "Desktop"],
    included: ["4 phone wallpapers", "4 desktop wallpapers", "Personal-use license"],
    theme: "soft",
    category: "Minimal",
  },
  {
    slug: "night-garden",
    name: "Night Garden",
    eyebrow: "04 / Botanical",
    description: "Sculptural leaves, quiet greens, and a dark background that lets them glow.",
    priceUsd: 12,
    art: "/art/night-garden.svg",
    colors: ["#152b27", "#547c68", "#d4bd83"],
    devices: ["Phone", "Desktop"],
    included: ["6 phone wallpapers", "6 desktop wallpapers", "Personal-use license"],
    theme: "garden",
    category: "Nature",
  },
  {
    slug: "signal",
    name: "Signal / 01",
    eyebrow: "05 / Limited study",
    description: "A crisp set of grids and glowing lines inspired by the city after rain.",
    priceUsd: 10,
    art: "/art/signal.svg",
    colors: ["#101722", "#5e9caa", "#f0aa7c"],
    devices: ["Phone", "Desktop"],
    included: ["4 phone wallpapers", "4 desktop wallpapers", "Personal-use license"],
    theme: "signal",
    category: "Cool",
  },
  {
    slug: "paper-sky",
    name: "Paper Sky",
    eyebrow: "06 / Minimal",
    description: "A restrained set of layered paper forms in stone, ink, and pale blue.",
    priceUsd: 8,
    art: "/art/paper-sky.svg",
    colors: ["#e4ded1", "#a7b9c3", "#353e4a"],
    devices: ["Phone", "Desktop"],
    included: ["4 phone wallpapers", "4 desktop wallpapers", "Personal-use license"],
    theme: "paper",
    category: "Minimal",
  },
];

export function getPack(slug: string): WallpaperPack | undefined {
  return packs.find((pack) => pack.slug === slug);
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}
