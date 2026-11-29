import { Inject, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { chef } from '@server/database/schema';
import type { Chef, CreateChefDto } from '@shared/api.interface';

@Injectable()
export class ChefService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  async findAll(): Promise<Chef[]> {
    const rows = await this.db.select().from(chef);
    return rows.map((row) => this.toDto(row));
  }

  async findEnabled(): Promise<Chef[]> {
    const rows = await this.db.select().from(chef).where(eq(chef.enabled, true));
    return rows.map((row) => this.toDto(row));
  }

  async findByUserId(userId: string): Promise<Chef | null> {
    const rows = await this.db.select().from(chef).where(eq(chef.userId, userId)).limit(1);
    return rows.length > 0 ? this.toDto(rows[0]) : null;
  }

  async create(dto: CreateChefDto): Promise<Chef> {
    const existing = await this.db.select().from(chef).where(eq(chef.userId, dto.userId)).limit(1);
    if (existing.length > 0) {
      throw new ConflictException('该厨师已存在');
    }

    const inserted = await this.db
      .insert(chef)
      .values({ userId: dto.userId, name: dto.name, enabled: true })
      .returning();

    return this.toDto(inserted[0]);
  }

  async updateEnabled(id: string, enabled: boolean): Promise<Chef> {
    const updated = await this.db
      .update(chef)
      .set({ enabled })
      .where(eq(chef.id, id))
      .returning();

    if (updated.length === 0) throw new NotFoundException('厨师不存在');
    return this.toDto(updated[0]);
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.db.delete(chef).where(eq(chef.id, id)).returning();
    if (deleted.length === 0) throw new NotFoundException('厨师不存在');
  }

  private toDto(row: typeof chef.$inferSelect): Chef {
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      enabled: row.enabled,
    };
  }
}
