import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { Dish, DishListResponse, CreateDishDto, UpdateDishDto } from '@shared/api.interface';

export async function getDishes(category?: string): Promise<Dish[]> {
  const url = category ? `/api/menu/dishes?category=${encodeURIComponent(category)}` : '/api/menu/dishes';
  const { data } = await axiosForBackend.get<DishListResponse>(url);
  return data.items;
}

export async function getDish(id: string): Promise<Dish> {
  const { data } = await axiosForBackend.get<Dish>(`/api/menu/dishes/${id}`);
  return data;
}

export async function createDish(dto: CreateDishDto): Promise<Dish> {
  const { data } = await axiosForBackend.post<Dish>('/api/menu/dishes', dto);
  return data;
}

export async function updateDish(id: string, dto: UpdateDishDto): Promise<Dish> {
  const { data } = await axiosForBackend.patch<Dish>(`/api/menu/dishes/${id}`, dto);
  return data;
}

export async function deleteDish(id: string): Promise<void> {
  await axiosForBackend.delete(`/api/menu/dishes/${id}`);
}

export async function uploadDishImage(id: string, file: File): Promise<Dish> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await axiosForBackend.post<Dish>(`/api/menu/dishes/${id}/image`, formData);
  return data;
}
