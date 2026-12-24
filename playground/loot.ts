import type { IRandomPicker } from "@solidora/random";

// Your application code: it receives a provider and never knows which mode is behind it.
export function dropLoot(random: IRandomPicker): string {
  return random.pick({
    from: [
      { value: "common", chances: 70 },
      { value: "rare", chances: 25 },
      { value: "epic", chances: 5 },
    ],
  });
}
