import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express/multer';
import { MenuService } from './menu.service';
import type { Dish, DishListResponse, CreateDishDto, UpdateDishDto } from '@shared/api.interface';

@Controller('api/menu/dishes')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get()
  async list(@Query('category') category?: string): Promise<DishListResponse> {
    const items: Dish[] = await this.menuService.findAll(category);
    return { items };
  }

  @Get(':id')
  async detail(@Param('id') id: string): Promise<Dish> {
    return this.menuService.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateDishDto): Promise<Dish> {
    return this.menuService.create(dto);
  }

  @Post(':id/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadImage(
    @Param('id') id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string } | undefined,
  ): Promise<Dish> {
    if (!file) throw new BadRequestException('请上传图片');
    return this.menuService.uploadImage(id, file.buffer, file.originalname, file.mimetype);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateDishDto): Promise<Dish> {
    return this.menuService.update(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ ok: boolean }> {
    await this.menuService.remove(id);
    return { ok: true };
  }
}
