import { Module } from '@nestjs/common';
import { MenuController } from './menu.controller';
import { OpenApiMenuController } from './menu.openapi.controller';
import { MenuService } from './menu.service';

@Module({
  controllers: [MenuController, OpenApiMenuController],
  providers: [MenuService],
  exports: [MenuService],
})
export class MenuModule {}
