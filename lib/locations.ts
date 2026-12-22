export const norm = (s: string) =>
  s.toLocaleLowerCase("tr").trim().replace(/\s+(mahallesi|mahalle|mah\.?|köyü|ilçesi|ili)$/, "");

/** İki listeyi tekrarsız birleştirir; ilk listedeki yazım korunur. */
export function merge(base: string[], extra: string[]) {
  const seen = new Map<string, string>();
  [...base, ...extra].forEach((v) => seen.has(norm(v)) || seen.set(norm(v), v));
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "tr"));
}

export const match = (list: string[], values: string[]) => {
  for (const v of values) {
    const hit = list.find((item) => norm(item) === norm(v));
    if (hit) return hit;
  }
  return "";
};

// Veri büyük olduğu için yalnızca gerektiğinde indirilir.
const load = () => import("turkey-neighbourhoods");
const code = async (il: string) => (await load()).getCities().find((c) => norm(c.name) === norm(il))?.code;

export const getProvinces = async () => (await load()).getCities().map((c) => c.name);

export async function getDistricts(il: string): Promise<string[]> {
  const c = await code(il);
  return c ? (await load()).getDistrictsByCityCode(c) : [];
}

export async function getNeighbourhoods(il: string, ilce: string): Promise<string[]> {
  const c = await code(il);
  const district = match(await getDistricts(il), [ilce]);
  if (!c || !district) return [];
  return (await load()).getNeighbourhoodsByCityCodeAndDistrict(c, district).map((n) => n.replace(/ Mah$/, ""));
}
