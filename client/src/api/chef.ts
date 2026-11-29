import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { Chef, ChefListResponse, CreateChefDto } from '@shared/api.interface';

export async function getMyChefStatus(): Promise<{ isChef: boolean; chef?: Chef }> {
  const { data } = await axiosForBackend.get<{ isChef: boolean; chef?: Chef }>('/api/chefs/me');
  return data;
}

export async function getChefs(): Promise<Chef[]> {
  const { data } = await axiosForBackend.get<ChefListResponse>('/api/chefs');
  return data.items;
}

export async function createChef(dto: CreateChefDto): Promise<Chef> {
  const { data } = await axiosForBackend.post<Chef>('/api/chefs', dto);
  return data;
}

export async function updateChefEnabled(id: string, enabled: boolean): Promise<Chef> {
  const { data } = await axiosForBackend.patch<Chef>(`/api/chefs/${id}`, { enabled });
  return data;
}

export async function deleteChef(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/chefs/${id}`);
}
