import { Module } from '@nestjs/common';
import { OrderController } from './order.controller';
import { OpenApiOrdersController } from './order.openapi.controller';
import { OrderService } from './order.service';
import { NotificationService } from './notification.service';
import { ChefModule } from '../chef/chef.module';

@Module({
  imports: [ChefModule],
  controllers: [OrderController, OpenApiOrdersController],
  providers: [OrderService, NotificationService],
  exports: [OrderService],
})
export class OrderModule {}
