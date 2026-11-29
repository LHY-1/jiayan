import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase, FileService } from '@lark-apaas/fullstack-nestjs-core';
import { dish } from '@server/database/schema';
import type { Dish, CreateDishDto, UpdateDishDto } from '@shared/api.interface';

@Injectable()
export class MenuService {
  /** 签名 URL 内存缓存: fileKey → { url, expiresAt } */
  private readonly urlCache = new Map<string, { url: string; expiresAt: number }>();

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly fileService: FileService,
  ) {}

  async findAll(category?: string): Promise<Dish[]> {
    const rows = category
      ? await this.db.select().from(dish).where(eq(dish.category, category))
      : await this.db.select().from(dish);
    return Promise.all(rows.map((row) => this.toDtoWithImage(row)));
  }

  async findOne(id: string): Promise<Dish> {
    const rows = await this.db.select().from(dish).where(eq(dish.id, id)).limit(1);
    if (rows.length === 0) throw new NotFoundException('菜品不存在');
    return this.toDtoWithImage(rows[0]);
  }

  async create(dto: CreateDishDto): Promise<Dish> {
    const inserted = await this.db
      .insert(dish)
      .values({
        name: dto.name,
        category: dto.category,
        price: String(dto.price),
        tag: dto.tag ?? '',
        emoji: dto.emoji ?? '',
        description: dto.description ?? '',
      })
      .returning();
    return this.toDtoWithImage(inserted[0]);
  }

  async update(id: string, dto: UpdateDishDto): Promise<Dish> {
    const patch: Partial<typeof dish.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.category !== undefined) patch.category = dto.category;
    if (dto.price !== undefined) patch.price = String(dto.price);
    if (dto.tag !== undefined) patch.tag = dto.tag;
    if (dto.emoji !== undefined) patch.emoji = dto.emoji;
    if (dto.description !== undefined) patch.description = dto.description;

    const updated = await this.db
      .update(dish)
      .set(patch)
      .where(eq(dish.id, id))
      .returning();

    if (updated.length === 0) throw new NotFoundException('菜品不存在');
    return this.toDtoWithImage(updated[0]);
  }

  async uploadImage(id: string, file: Buffer, fileName: string, contentType: string): Promise<Dish> {
    const meta = await this.fileService.upload(file, { fileName, contentType });
    const updated = await this.db
      .update(dish)
      .set({ image: { bucket_id: meta.bucketID, file_path: meta.filePath } })
      .where(eq(dish.id, id))
      .returning();

    if (updated.length === 0) throw new NotFoundException('菜品不存在');
    return this.toDtoWithImage(updated[0]);
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.db.delete(dish).where(eq(dish.id, id)).returning();
    if (deleted.length === 0) throw new NotFoundException('菜品不存在');
  }

  private async getCachedSignedUrl(bucketId: string, filePath: string): Promise<string | null> {
    const cacheKey = `${bucketId}:${filePath}`;
    const now = Date.now();
    const cached = this.urlCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.url;
    }
    try {
      const url = await this.fileService.from(bucketId).createSignedUrl(filePath, 86400);
      this.urlCache.set(cacheKey, { url, expiresAt: now + 82800000 });
      return url;
    } catch {
      return null;
    }
  }

  private async toDtoWithImage(row: typeof dish.$inferSelect): Promise<Dish> {
    const dto: Dish = {
      id: row.id,
      name: row.name,
      category: row.category,
      price: Number(row.price),
      tag: row.tag ?? '',
      emoji: row.emoji ?? '',
      description: row.description ?? '',
    };
    if (row.image) {
      const url = await this.getCachedSignedUrl(row.image.bucket_id, row.image.file_path);
      if (url) dto.imageUrl = url;
    }
    return dto;
  }
}
