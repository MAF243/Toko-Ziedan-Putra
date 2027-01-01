import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  SetMetadata,
} from '@nestjs/common';
import { Permission } from '../security/policy';
import { tenant, type AppRequest } from '../security/context';
import { CreateSaleDto, SaleListDto } from './sales.dto';
import { SalesService } from './sales.service';

@Controller('organizations/:orgId/sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}
  @Post()
  @Permission('sale.create')
  create(
    @Req() req: AppRequest,
    @Body() dto: CreateSaleDto,
    @Headers('idempotency-key') key: string | undefined,
  ) {
    return this.sales.post(tenant(req), dto, key, req.requestId);
  }
  @Get()
  @Permission('sale.read')
  @SetMetadata('businessQuery', true)
  list(@Req() req: AppRequest, @Query() query: SaleListDto) {
    return this.sales.list(tenant(req), query);
  }
  @Get(':id')
  @Permission('sale.read')
  detail(@Req() req: AppRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.sales.detail(tenant(req), id);
  }
}
