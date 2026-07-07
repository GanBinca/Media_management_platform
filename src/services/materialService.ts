import type { AppData, Material, MaterialInput } from '../types';
import { makeId } from '../utils/format';

export interface MaterialMutationResult {
  data: AppData;
  material: Material;
}

export function addMaterialToData(data: AppData, input: MaterialInput): MaterialMutationResult {
  const now = new Date().toISOString();
  const material: Material = {
    ...input,
    id: makeId('material'),
    createdAt: now,
    updatedAt: now
  };

  return {
    material,
    data: {
      ...data,
      materials: [material, ...data.materials]
    }
  };
}

export function updateMaterialInData(data: AppData, id: string, patch: Partial<MaterialInput>) {
  const now = new Date().toISOString();
  return {
    ...data,
    materials: data.materials.map((material) => (material.id === id ? { ...material, ...patch, updatedAt: now } : material))
  };
}

export function deleteMaterialFromData(data: AppData, id: string) {
  return {
    ...data,
    materials: data.materials.filter((material) => material.id !== id)
  };
}

