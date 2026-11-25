/** Sri Lanka's 9 provinces and 25 districts. Values are stored as these English names. */
export const PROVINCE_DISTRICTS = {
  Western: ['Colombo', 'Gampaha', 'Kalutara'],
  Central: ['Kandy', 'Matale', 'Nuwara Eliya'],
  Southern: ['Galle', 'Matara', 'Hambantota'],
  Northern: ['Jaffna', 'Kilinochchi', 'Mannar', 'Vavuniya', 'Mullaitivu'],
  Eastern: ['Batticaloa', 'Ampara', 'Trincomalee'],
  'North Western': ['Kurunegala', 'Puttalam'],
  'North Central': ['Anuradhapura', 'Polonnaruwa'],
  Uva: ['Badulla', 'Monaragala'],
  Sabaragamuwa: ['Ratnapura', 'Kegalle'],
} as const;

export type Province = keyof typeof PROVINCE_DISTRICTS;
export type District = (typeof PROVINCE_DISTRICTS)[Province][number];

export const PROVINCES = Object.keys(PROVINCE_DISTRICTS) as Province[];
export const DISTRICTS = PROVINCES.flatMap((p) => [...PROVINCE_DISTRICTS[p]]) as District[];

const DISTRICT_TO_PROVINCE = new Map<string, Province>(
  PROVINCES.flatMap((p) => PROVINCE_DISTRICTS[p].map((d) => [d, p] as const)),
);

export function provinceOfDistrict(district: string): Province | undefined {
  return DISTRICT_TO_PROVINCE.get(district);
}

export function isDistrictInProvince(district: string, province: string): boolean {
  return DISTRICT_TO_PROVINCE.get(district) === province;
}
