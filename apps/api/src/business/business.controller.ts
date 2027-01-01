import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  SetMetadata,
} from '@nestjs/common';
import { Permission } from '../security/policy';
import { tenant, type AppRequest } from '../security/context';
import { CatalogService } from './catalog.service';
import { InventoryService } from './inventory.service';
import {
  StoreDto,
  StorePatchDto,
  CategoryDto,
  CategoryPatchDto,
  ProductDto,
  ProductPatchDto,
  SupplierDto,
  SupplierPatchDto,
  ProductSupplierDto,
  ProductSupplierPatchDto,
  ListDto,
  ProductListDto,
  InventoryDto,
  InventoryListDto,
  MovementListDto,
  AdjustmentDto,
  RestockDto,
} from './business.dto';
const ListQuery = () => SetMetadata('businessQuery', true);
@Controller('organizations/:orgId')
export class BusinessController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly inventory: InventoryService,
  ) {}

  @Get('stores') @Permission('store.read') @ListQuery() stores(
    @Req() req: AppRequest,
    @Query() q: ListDto,
  ) {
    return this.catalog.stores(tenant(req), q);
  }
  @Get('stores/:id') @Permission('store.read') store(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.store(tenant(req), id);
  }
  @Post('stores') @Permission('store.manage') createStore(
    @Req() req: AppRequest,
    @Body() dto: StoreDto,
  ) {
    return this.catalog.createStore(tenant(req), dto, req.requestId);
  }
  @Patch('stores/:id') @Permission('store.manage') updateStore(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: StorePatchDto,
  ) {
    return this.catalog.updateStore(tenant(req), id, dto, req.requestId);
  }

  @Get('categories') @Permission('category.read') @ListQuery() categories(
    @Req() req: AppRequest,
    @Query() q: ListDto,
  ) {
    return this.catalog.categories(tenant(req), q);
  }
  @Get('categories/:id') @Permission('category.read') category(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.category(tenant(req), id);
  }
  @Post('categories') @Permission('category.manage') createCategory(
    @Req() req: AppRequest,
    @Body() dto: CategoryDto,
  ) {
    return this.catalog.createCategory(tenant(req), dto, req.requestId);
  }
  @Patch('categories/:id') @Permission('category.manage') updateCategory(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CategoryPatchDto,
  ) {
    return this.catalog.updateCategory(tenant(req), id, dto, req.requestId);
  }

  @Get('products') @Permission('product.read') @ListQuery() products(
    @Req() req: AppRequest,
    @Query() q: ProductListDto,
  ) {
    return this.catalog.products(tenant(req), q);
  }
  @Get('products/:id') @Permission('product.read') product(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.product(tenant(req), id);
  }
  @Post('products') @Permission('product.manage') createProduct(
    @Req() req: AppRequest,
    @Body() dto: ProductDto,
  ) {
    return this.catalog.createProduct(tenant(req), dto, req.requestId);
  }
  @Patch('products/:id') @Permission('product.manage') updateProduct(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductPatchDto,
  ) {
    return this.catalog.updateProduct(tenant(req), id, dto, req.requestId);
  }

  @Get('suppliers') @Permission('supplier.read') @ListQuery() suppliers(
    @Req() req: AppRequest,
    @Query() q: ListDto,
  ) {
    return this.catalog.suppliers(tenant(req), q);
  }
  @Get('suppliers/:id') @Permission('supplier.read') supplier(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalog.supplier(tenant(req), id);
  }
  @Post('suppliers') @Permission('supplier.manage') createSupplier(
    @Req() req: AppRequest,
    @Body() dto: SupplierDto,
  ) {
    return this.catalog.createSupplier(tenant(req), dto, req.requestId);
  }
  @Patch('suppliers/:id') @Permission('supplier.manage') updateSupplier(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SupplierPatchDto,
  ) {
    return this.catalog.updateSupplier(tenant(req), id, dto, req.requestId);
  }

  @Get('products/:productId/suppliers')
  @Permission('product.read')
  @ListQuery()
  links(
    @Req() req: AppRequest,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() q: ListDto,
  ) {
    return this.catalog.links(tenant(req), productId, q);
  }
  @Post('products/:productId/suppliers') @Permission('product.manage') link(
    @Req() req: AppRequest,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() dto: ProductSupplierDto,
  ) {
    return this.catalog.link(tenant(req), productId, dto, req.requestId);
  }
  @Patch('products/:productId/suppliers/:id')
  @Permission('product.manage')
  updateLink(
    @Req() req: AppRequest,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductSupplierPatchDto,
  ) {
    return this.catalog.updateLink(
      tenant(req),
      productId,
      id,
      dto,
      req.requestId,
    );
  }
  @Get('inventory') @Permission('inventory.read') @ListQuery() inventories(
    @Req() req: AppRequest,
    @Query() q: InventoryListDto,
  ) {
    return this.inventory.list(tenant(req), q);
  }
  @Post('inventory') @Permission('inventory.adjust') createInventory(
    @Req() req: AppRequest,
    @Body() dto: InventoryDto,
  ) {
    return this.inventory.create(tenant(req), dto, req.requestId);
  }
  @Post('inventory/adjustments') @Permission('inventory.adjust') adjust(
    @Req() req: AppRequest,
    @Body() dto: AdjustmentDto,
  ) {
    return this.inventory.adjust(tenant(req), dto, req.requestId);
  }
  @Post('inventory/restock') @Permission('inventory.adjust') restock(
    @Req() req: AppRequest,
    @Body() dto: RestockDto,
  ) {
    return this.inventory.restock(tenant(req), dto, req.requestId);
  }
  @Get('inventory/:id') @Permission('inventory.read') balance(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inventory.get(tenant(req), id);
  }
  @Get('stock-movements')
  @Permission('stock_movement.read')
  @ListQuery()
  movements(@Req() req: AppRequest, @Query() q: MovementListDto) {
    return this.inventory.movements(tenant(req), q);
  }
  @Get('stock-movements/:id') @Permission('stock_movement.read') movement(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inventory.movement(tenant(req), id);
  }
}
