import { Controller, Get } from '@nestjs/common';
import { MenuService } from './menu.service';
import type { Dish, OpenApiDish, OpenApiDishListResponse } from '@shared/api.interface';

/**
 * 菜单对外开放接口（API Key 鉴权，供飞书智能体作为工具调用）。
 * 返回精简菜单：去掉会过期的 imageUrl 签名地址，只留智能体匹配菜品所需字段。
 */
@Controller('openapi/menu')
export class OpenApiMenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get()
  async list(): Promise<OpenApiDishListResponse> {
    const dishes: Dish[] = await this.menuService.findAll();
    const items: OpenApiDish[] = dishes.map((d: Dish) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      price: d.price,
      tag: d.tag,
      emoji: d.emoji,
      description: d.description,
    }));
    return { items };
  }
}
