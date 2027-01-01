import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  SetMetadata,
} from '@nestjs/common';
import type { Response } from 'express';
import { Permission } from '../security/policy';
import { tenant, type AppRequest } from '../security/context';
import {
  ImportListDto,
  ImportMappingDto,
  ImportPageDto,
  ImportRevisionDto,
} from './historical-import.dto';
import { HistoricalImportService } from './historical-import.service';

const importContext = (req: AppRequest) => ({
  ...tenant(req),
  sessionId: req.authSession!.id,
});
@Controller('organizations/:orgId/historical-imports')
export class HistoricalImportController {
  constructor(private readonly imports: HistoricalImportService) {}
  @Post()
  @Permission('historical-import.manage')
  upload(
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
    @Headers('idempotency-key') key: string | undefined,
  ) {
    return this.imports.upload(
      importContext(req),
      req,
      res,
      key,
      req.requestId,
    );
  }
  @Get()
  @Permission('historical-import.manage')
  @SetMetadata('businessQuery', true)
  list(@Req() req: AppRequest, @Query() query: ImportListDto) {
    return this.imports.list(importContext(req), query);
  }
  @Get(':id')
  @Permission('historical-import.manage')
  detail(@Req() req: AppRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.imports.detail(importContext(req), id);
  }
  @Patch(':id/mapping')
  @Permission('historical-import.manage')
  mapping(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImportMappingDto,
  ) {
    return this.imports.mapping(importContext(req), id, dto, req.requestId);
  }
  @Post(':id/validate')
  @Permission('historical-import.manage')
  validate(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImportRevisionDto,
  ) {
    return this.imports.validate(importContext(req), id, dto, req.requestId);
  }
  @Get(':id/preview')
  @Permission('historical-import.manage')
  @SetMetadata('businessQuery', true)
  preview(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ImportPageDto,
  ) {
    return this.imports.preview(importContext(req), id, query);
  }
  @Get(':id/issues')
  @Permission('historical-import.manage')
  @SetMetadata('businessQuery', true)
  issues(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ImportPageDto,
  ) {
    return this.imports.issues(importContext(req), id, query);
  }
  @Post(':id/confirm')
  @Permission('historical-import.manage')
  confirm(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.imports.confirm(importContext(req), id, req.requestId);
  }
}
