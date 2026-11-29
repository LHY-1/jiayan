import { Controller, Get, Post, Patch, Delete, Param, Body, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ChefService } from './chef.service';
import type { Chef, ChefListResponse, CreateChefDto } from '@shared/api.interface';

@Controller('api/chefs')
export class ChefController {
  constructor(private readonly chefService: ChefService) {}

  @Get('me')
  async me(@Req() req: Request): Promise<{ isChef: boolean; chef?: Chef }> {
    const userId = req.userContext?.userId ?? '';
    if (!userId) return { isChef: false };
    const chef = await this.chefService.findByUserId(userId);
    return chef ? { isChef: true, chef } : { isChef: false };
  }

  @Get()
  async list(): Promise<ChefListResponse> {
    const items = await this.chefService.findAll();
    return { items };
  }

  @Post()
  async create(@Body() dto: CreateChefDto): Promise<Chef> {
    return this.chefService.create(dto);
  }

  @Patch(':id')
  async updateEnabled(
    @Param('id') id: string,
    @Body() body: { enabled: boolean },
  ): Promise<Chef> {
    return this.chefService.updateEnabled(id, body.enabled);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ ok: boolean }> {
    await this.chefService.remove(id);
    return { ok: true };
  }
}
