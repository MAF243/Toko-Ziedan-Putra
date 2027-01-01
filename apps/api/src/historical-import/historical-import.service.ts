import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { isUUID, validate } from 'class-validator';
import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { CONFIG, type AppConfig } from '../config';
import { Database } from '../database';
import { Prisma, type HistoricalImportBatch } from '../generated/prisma/client';
import type { AppRequest, TenantContext } from '../security/context';
import { businessError, envelope, pageArgs } from '../business/catalog.service';
import {
  ImportListDto,
  ImportMappingDto,
  ImportPageDto,
  ImportRevisionDto,
  ImportUploadDto,
} from './historical-import.dto';
import type {
  ImportBatchView,
  ImportPreviewRow,
  StagingIssue,
} from './historical-import.projection';
import type {
  CanonicalHistoricalRow,
  ColumnAssignment,
  DataOrigin,
  ImportFormat,
  ImportGranularity,
} from './historical-import.contract';
import { LocalImportStorage } from './local-import-storage';
import { ImportFileError } from './import-storage';
import { receiveImportUpload } from './import-upload';
import { parseImportFile } from './import-parser-runner';
import { compileMapping, mapRow } from './column-mapping';
import { validateHistoricalRow } from './row-validation';
import {
  classifyHistoricalDuplicate,
  historicalIdentity,
  sourceFileHash,
  type SemanticIdentity,
} from './duplicate-identity';

export type ImportContext = TenantContext & { sessionId: string };
const day = 86_400_000;
const asJson = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const include = {
  store: { select: { name: true } },
  source: { select: { identifier: true } },
} as const;
type Batch = Prisma.HistoricalImportBatchGetPayload<{
  include: typeof include;
}>;
const issue = (code: string): StagingIssue => ({ code, severity: 'ERROR' });

@Injectable()
export class HistoricalImportService implements OnModuleDestroy {
  private readonly storage: LocalImportStorage | undefined;
  constructor(
    private readonly db: Database,
    @Inject(CONFIG) config: AppConfig,
  ) {
    this.storage = config.IMPORT_STORAGE_ROOT
      ? new LocalImportStorage(config.IMPORT_STORAGE_ROOT)
      : undefined;
  }
  async onModuleDestroy() {
    await this.storage?.close();
  }
  private files() {
    if (!this.storage) throw new ServiceUnavailableException();
    return this.storage;
  }
  /** Recheck current membership after I/O; lock it during each state transition. */
  private async authorize(tx: Prisma.TransactionClient, ctx: ImportContext) {
    await tx.$queryRaw`SELECT id FROM public."Session" WHERE id=${ctx.sessionId}::uuid FOR SHARE`;
    const session = await tx.session.findUnique({
      where: { id: ctx.sessionId },
    });
    if (
      !session ||
      session.userId !== ctx.userId ||
      session.activeOrganizationId !== ctx.organizationId ||
      session.expiresAt.getTime() <= Date.now()
    )
      throw new NotFoundException();
    await tx.$queryRaw`SELECT id FROM public."Membership" WHERE "organizationId"=${ctx.organizationId}::uuid AND "userId"=${ctx.userId}::uuid FOR SHARE`;
    const membership = await tx.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: ctx.organizationId,
          userId: ctx.userId,
        },
      },
      include: { user: true, role: { include: { permissions: true } } },
    });
    if (
      !membership ||
      membership.status !== 'ACTIVE' ||
      membership.user.status !== 'ACTIVE'
    )
      throw new NotFoundException();
    if (
      !['DEVELOPER', 'OWNER'].includes(membership.roleCode) ||
      !membership.role.permissions.some(
        (p) => p.permissionCode === 'historical-import.manage',
      )
    )
      throw new ForbiddenException();
  }
  private async store(
    tx: Prisma.TransactionClient,
    ctx: ImportContext,
    id: string,
    requireActive = true,
  ) {
    const store = await tx.store.findFirst({
      where: { id, organizationId: ctx.organizationId },
    });
    if (!store) throw new NotFoundException();
    if (requireActive && !store.isActive) throw new ConflictException();
    return store;
  }
  private async audit(
    tx: Prisma.TransactionClient,
    ctx: ImportContext,
    id: string,
    action: string,
    requestId: string,
    metadata: Prisma.InputJsonValue,
  ) {
    await tx.auditLog.create({
      data: {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        entityId: id,
        action,
        requestId,
        metadata,
      },
    });
  }
  private async view(
    batch: Batch,
    tx: Prisma.TransactionClient = this.db,
  ): Promise<ImportBatchView> {
    const revision = batch.mappingRevision
      ? await tx.historicalImportRevision.findUnique({
          where: {
            organizationId_batchId_revision: {
              organizationId: batch.organizationId,
              batchId: batch.id,
              revision: batch.mappingRevision,
            },
          },
        })
      : null;
    return {
      id: batch.id,
      storeId: batch.storeId,
      storeName: batch.store.name,
      sourceIdentifier: batch.source.identifier,
      sourceType: batch.sourceType as DataOrigin,
      granularity: batch.granularity as ImportGranularity,
      timezone: batch.timezone,
      format: batch.format as ImportFormat,
      originalFilename: batch.originalFilename,
      rawFileSha256: batch.rawFileSha256,
      createdAt: batch.createdAt.toISOString(),
      expiresAt: batch.expiresAt.toISOString(),
      status:
        batch.status === 'CONFIRMED'
          ? 'CONFIRMED'
          : batch.expiresAt.getTime() <= Date.now()
            ? 'EXPIRED'
            : (batch.status as ImportBatchView['status']),
      headers: batch.headers as string[],
      sheets: batch.sheets as string[],
      sheetName: batch.sheetName,
      mapping: (revision?.assignments ?? []) as unknown as ColumnAssignment[],
      mappingRevision: batch.mappingRevision,
      validationRevision: batch.validationRevision,
      validRowCount: batch.validRowCount,
      invalidRowCount: batch.invalidRowCount,
      duplicateCount: batch.duplicateCount,
      conflictCount: batch.conflictCount,
      fileReplay: batch.fileReplay,
      issues: batch.issues as unknown as StagingIssue[],
    };
  }
  private async batch(
    tx: Prisma.TransactionClient,
    ctx: ImportContext,
    id: string,
    active = true,
  ): Promise<Batch> {
    const batch = await tx.historicalImportBatch.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include,
    });
    if (!batch) throw new NotFoundException();
    if (
      active &&
      (batch.expiresAt.getTime() <= Date.now() || batch.rawPurgedAt)
    )
      throw new GoneException();
    return batch;
  }
  private uploadError(error: unknown): never {
    if (error instanceof ImportFileError) {
      if (['FILE_LIMIT', 'LIMIT_FILE_SIZE'].includes(error.code))
        throw new HttpException('Upload limit exceeded', 413);
      if (['UPLOAD_BUSY', 'PARSER_BUSY'].includes(error.code))
        throw new HttpException('Import processing busy', 429);
      if (error.code === 'PRIVATE_STORAGE_UNAVAILABLE')
        throw new ServiceUnavailableException();
      throw new BadRequestException();
    }
    businessError(error);
  }
  async upload(
    ctx: ImportContext,
    req: AppRequest,
    res: Response,
    key: string | undefined,
    requestId: string,
  ) {
    if (!key || !isUUID(key)) throw new BadRequestException();
    const storage = this.files();
    let objectKey: string | undefined;
    let retained = false;
    try {
      const received = await receiveImportUpload(req, res, storage);
      objectKey = received.file.key;
      const dto = plainToInstance(ImportUploadDto, received.fields);
      if (
        (
          await validate(dto, {
            whitelist: true,
            forbidNonWhitelisted: true,
            forbidUnknownValues: true,
          })
        ).length
      )
        throw new BadRequestException();
      await this.db.$transaction(async (tx) => {
        await this.authorize(tx, ctx);
        await this.store(tx, ctx, dto.storeId);
      });
      const parsed = await parseImportFile(
        await storage.read(objectKey),
        received.file.format,
        dto.sheetName,
      );
      const fingerprint = sourceFileHash(
        Buffer.from(
          JSON.stringify([
            dto.storeId,
            dto.sourceIdentifier,
            dto.sourceType,
            dto.granularity,
            dto.timezone,
            received.file.format,
            dto.sheetName ?? null,
            received.file.sha256,
          ]),
        ),
      );
      const batch = await this.db.$transaction(async (tx) => {
        await this.authorize(tx, ctx);
        await this.store(tx, ctx, dto.storeId);
        // Serializes this actor's retry key before lookup, without holding a lock during upload/parse.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${ctx.organizationId}:${ctx.userId}:${key}`}, 0))`;
        const existing = await tx.historicalImportBatch.findUnique({
          where: {
            organizationId_createdByUserId_idempotencyKey: {
              organizationId: ctx.organizationId,
              createdByUserId: ctx.userId,
              idempotencyKey: key,
            },
          },
          include,
        });
        if (existing) {
          if (existing.requestFingerprint !== fingerprint)
            throw new ConflictException();
          if (existing.expiresAt.getTime() <= Date.now())
            throw new GoneException();
          return existing;
        }
        const source = await tx.historicalImportSource.upsert({
          where: {
            organizationId_identifier: {
              organizationId: ctx.organizationId,
              identifier: dto.sourceIdentifier,
            },
          },
          create: {
            organizationId: ctx.organizationId,
            identifier: dto.sourceIdentifier,
          },
          update: {},
        });
        const replay = await tx.historicalImportBatch.findFirst({
          where: {
            organizationId: ctx.organizationId,
            sourceId: source.id,
            storeId: dto.storeId,
            rawFileSha256: received.file.sha256,
          },
          select: { id: true },
        });
        const now = new Date();
        const created = await tx.historicalImportBatch.create({
          data: {
            organizationId: ctx.organizationId,
            storeId: dto.storeId,
            sourceId: source.id,
            createdByUserId: ctx.userId,
            idempotencyKey: key,
            requestFingerprint: fingerprint,
            storageKey: received.file.key,
            rawFileSha256: received.file.sha256,
            fileSize: received.file.size,
            originalFilename: received.file.originalFilename,
            format: received.file.format,
            granularity: dto.granularity,
            sourceType: dto.sourceType,
            timezone: dto.timezone,
            createdAt: now,
            expiresAt: new Date(now.getTime() + day),
            retentionUntil: new Date(now.getTime() + 7 * day),
            headers: asJson(parsed.table?.headers ?? []),
            sheets: asJson(parsed.sheets),
            sheetName: parsed.sheetName,
            issues: asJson(parsed.issues.slice(0, 64)),
            status:
              parsed.table ||
              parsed.issues.some((i) => i.code === 'SHEET_SELECTION_REQUIRED')
                ? 'MAPPING_REQUIRED'
                : 'INVALID',
            fileReplay: Boolean(replay),
          },
          include,
        });
        await this.audit(
          tx,
          ctx,
          created.id,
          'historical-import.upload',
          requestId,
          {
            format: created.format,
            fileSize: created.fileSize,
            rawFileSha256: created.rawFileSha256,
            sourceType: created.sourceType,
          },
        );
        return created;
      });
      retained = batch.storageKey === objectKey;
      return await this.view(batch);
    } catch (error) {
      this.uploadError(error);
    } finally {
      if (objectKey && !retained) await storage.delete(objectKey);
    }
  }
  async list(ctx: ImportContext, q: ImportListDto) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      if (q.storeId) await this.store(tx, ctx, q.storeId, false);
      const where = {
        organizationId: ctx.organizationId,
        ...(q.storeId && { storeId: q.storeId }),
      };
      const [items, total] = await Promise.all([
        tx.historicalImportBatch.findMany({
          where,
          include,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...pageArgs(q),
        }),
        tx.historicalImportBatch.count({ where }),
      ]);
      return envelope(
        await Promise.all(items.map((item) => this.view(item, tx))),
        total,
        q,
      );
    });
  }
  async detail(ctx: ImportContext, id: string) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      return this.view(await this.batch(tx, ctx, id, false), tx);
    });
  }
  private async claim(
    ctx: ImportContext,
    id: string,
    expectedRevision: number,
  ) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      const batch = await this.batch(tx, ctx, id);
      await this.store(tx, ctx, batch.storeId);
      if (batch.mappingRevision !== expectedRevision)
        throw new ConflictException();
      const claimToken = randomUUID();
      const changed = await tx.historicalImportBatch.updateMany({
        where: {
          id,
          organizationId: ctx.organizationId,
          mappingRevision: expectedRevision,
          OR: [{ claimToken: null }, { claimExpiresAt: { lt: new Date() } }],
        },
        data: { claimToken, claimExpiresAt: new Date(Date.now() + 120_000) },
      });
      if (changed.count !== 1) throw new ConflictException();
      return { batch, claimToken };
    });
  }
  private async release(id: string, claimToken: string) {
    await this.db.historicalImportBatch.updateMany({
      where: { id, claimToken },
      data: { claimToken: null, claimExpiresAt: null },
    });
  }
  private async claimed(
    tx: Prisma.TransactionClient,
    ctx: ImportContext,
    id: string,
    token: string,
  ) {
    await this.authorize(tx, ctx);
    await tx.$queryRaw`SELECT id FROM public."HistoricalImportBatch" WHERE id=${id}::uuid AND "organizationId"=${ctx.organizationId}::uuid FOR UPDATE`;
    const batch = await this.batch(tx, ctx, id);
    if (
      batch.claimToken !== token ||
      !batch.claimExpiresAt ||
      batch.claimExpiresAt.getTime() <= Date.now()
    )
      throw new ConflictException();
    await this.store(tx, ctx, batch.storeId);
    return batch;
  }
  async mapping(
    ctx: ImportContext,
    id: string,
    dto: ImportMappingDto,
    requestId: string,
  ) {
    const { batch, claimToken } = await this.claim(
      ctx,
      id,
      dto.expectedRevision,
    );
    try {
      if (dto.expectedRevision >= 1000) throw new ConflictException();
      const parsed = await parseImportFile(
        await this.files().read(batch.storageKey),
        batch.format as ImportFormat,
        dto.sheetName ?? batch.sheetName ?? undefined,
      );
      const assignments = dto.assignments as ColumnAssignment[];
      const mapping = compileMapping(
        parsed.table?.headers ?? [],
        assignments,
        batch.granularity as ImportGranularity,
      );
      const issues = [...parsed.issues, ...mapping.issues].slice(0, 64);
      return await this.db.$transaction(async (tx) => {
        await this.claimed(tx, ctx, id, claimToken);
        const revision = dto.expectedRevision + 1;
        await tx.historicalImportRevision.create({
          data: {
            organizationId: ctx.organizationId,
            batchId: id,
            revision,
            assignments: asJson(assignments),
            headers: asJson(parsed.table?.headers ?? []),
            sheetName: parsed.sheetName,
            createdByUserId: ctx.userId,
          },
        });
        const updated = await tx.historicalImportBatch.update({
          where: { id },
          data: {
            mappingRevision: revision,
            headers: asJson(parsed.table?.headers ?? []),
            sheetName: parsed.sheetName,
            sheets: asJson(parsed.sheets),
            status: 'MAPPING_REQUIRED',
            issues: asJson(issues),
            validRowCount: 0,
            invalidRowCount: 0,
            duplicateCount: 0,
            conflictCount: 0,
            claimToken: null,
            claimExpiresAt: null,
          },
          include,
        });
        await this.audit(tx, ctx, id, 'historical-import.mapping', requestId, {
          mappingRevision: revision,
        });
        return this.view(updated, tx);
      });
    } catch (error) {
      this.uploadError(error);
    } finally {
      await this.release(id, claimToken);
    }
  }
  async validate(
    ctx: ImportContext,
    id: string,
    dto: ImportRevisionDto,
    requestId: string,
  ) {
    const { batch, claimToken } = await this.claim(
      ctx,
      id,
      dto.expectedRevision,
    );
    try {
      if (!batch.mappingRevision) throw new ConflictException();
      if (batch.validationRevision === batch.mappingRevision)
        return this.view(batch);
      const revision = await this.db.historicalImportRevision.findUniqueOrThrow(
        {
          where: {
            organizationId_batchId_revision: {
              organizationId: ctx.organizationId,
              batchId: id,
              revision: batch.mappingRevision,
            },
          },
        },
      );
      await this.db.historicalImportBatch.updateMany({
        where: { id, claimToken },
        data: { status: 'VALIDATING' },
      });
      const parsed = await parseImportFile(
        await this.files().read(batch.storageKey),
        batch.format as ImportFormat,
        batch.sheetName ?? undefined,
      );
      const mapping = compileMapping(
        parsed.table?.headers ?? [],
        revision.assignments as unknown as ColumnAssignment[],
        batch.granularity as ImportGranularity,
      );
      const fileIssues: StagingIssue[] = [
        ...parsed.issues,
        ...mapping.issues,
      ].slice(0, 64);
      const rows: Array<ImportPreviewRow & { identity?: SemanticIdentity }> =
        [];
      if (parsed.table && mapping.ok) {
        const skus = new Set<string>();
        const policy = {
          granularity: batch.granularity as ImportGranularity,
          sourceType: batch.sourceType as DataOrigin,
          timezone: batch.timezone,
          earliestDate: '1900-01-01',
          latestSalesDate: new Intl.DateTimeFormat('en-CA', {
            timeZone: batch.timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(batch.createdAt),
          earliestInstant: '1900-01-01T00:00:00Z',
          latestInstant: batch.createdAt.toISOString(),
          maxQuantity: 2_147_483_647,
          maxFieldBytes: 4096,
        };
        for (const sourceRow of parsed.table.rows) {
          const mapped = mapRow(mapping.value, sourceRow);
          const checked = mapped.ok
            ? validateHistoricalRow(mapped.value, policy)
            : mapped;
          const normalized =
            checked.ok && 'row' in checked.value ? checked.value.row : null;
          const issues: StagingIssue[] = [
            ...parsed.issues.filter(
              (i) => i.reference?.record === sourceRow.reference.record,
            ),
            ...checked.issues,
          ];
          if (normalized) skus.add(normalized.productSku);
          rows.push({
            record: sourceRow.reference.record,
            reference: sourceRow.reference,
            normalized,
            productId: null,
            classification:
              normalized && !issues.some((i) => i.severity === 'ERROR')
                ? 'VALID'
                : 'INVALID',
            duplicate: 'DISTINCT',
            issues,
          });
        }
        const products = await this.db.product.findMany({
          where: { organizationId: ctx.organizationId, sku: { in: [...skus] } },
          select: { id: true, sku: true, isActive: true },
        });
        const bySku = new Map(products.map((p) => [p.sku, p]));
        for (const row of rows) {
          if (!row.normalized) continue;
          const product = bySku.get(row.normalized.productSku);
          if (!product || !product.isActive) {
            row.issues.push({
              ...issue(product ? 'PRODUCT_INACTIVE' : 'PRODUCT_NOT_FOUND'),
              reference: row.reference,
              field: 'product_sku',
            });
            row.classification = 'INVALID';
            continue;
          }
          row.productId = product.id;
          row.identity = historicalIdentity(row.normalized, {
            organizationId: ctx.organizationId,
            sourceId: batch.sourceId,
            storeId: batch.storeId,
            productId: product.id,
            timezone: batch.timezone,
            sourceType: batch.sourceType as DataOrigin,
          });
          if (batch.sourceType === 'UNKNOWN')
            row.issues.push({
              code: 'SOURCE_DECLARATION_REQUIRED',
              severity: 'WARNING',
              reference: row.reference,
            });
        }
        await this.duplicates(batch, rows);
      }
      return await this.db.$transaction(
        async (tx) => {
          await this.claimed(tx, ctx, id, claimToken);
          // Resource state may have changed while parsing; do not publish a stale active-product decision.
          const productIds = [
            ...new Set(
              rows.flatMap((row) => (row.productId ? [row.productId] : [])),
            ),
          ];
          const activeProducts = new Set(
            (
              await tx.product.findMany({
                where: {
                  organizationId: ctx.organizationId,
                  id: { in: productIds },
                  isActive: true,
                },
                select: { id: true },
              })
            ).map((p) => p.id),
          );
          for (const row of rows)
            if (row.productId && !activeProducts.has(row.productId)) {
              row.classification = 'INVALID';
              row.issues.push({
                ...issue('PRODUCT_INACTIVE'),
                reference: row.reference,
                field: 'product_sku',
              });
            }
          for (let offset = 0; offset < rows.length; offset += 200) {
            const chunk = rows.slice(offset, offset + 200);
            await tx.historicalImportRow.createMany({
              data: chunk.map((row) => ({
                organizationId: ctx.organizationId,
                batchId: id,
                revision: batch.mappingRevision,
                record: row.record,
                reference: asJson(row.reference),
                normalized: row.normalized
                  ? asJson(row.normalized)
                  : Prisma.DbNull,
                productId: row.productId,
                classification: row.classification,
                duplicate: row.duplicate,
                issues: asJson(row.issues.slice(0, 32)),
                sourceId: batch.sourceId,
                semanticKey: row.identity?.key,
                semanticPayload: row.identity?.payload,
                keySha256: row.identity?.keySha256,
                payloadSha256: row.identity?.payloadSha256,
              })),
            });
            const rowIssues = chunk.flatMap((row) =>
              row.issues.slice(0, 32).map((entry, sequence) => ({
                organizationId: ctx.organizationId,
                batchId: id,
                revision: batch.mappingRevision,
                record: row.record,
                sequence,
                issue: asJson(entry),
              })),
            );
            if (rowIssues.length)
              await tx.historicalImportValidationIssue.createMany({
                data: rowIssues,
              });
          }
          const invalid = rows.filter(
            (row) => row.classification === 'INVALID',
          ).length;
          const conflicts = rows.filter(
            (row) => row.duplicate === 'CONFLICT',
          ).length;
          const updated = await tx.historicalImportBatch.update({
            where: { id },
            data: {
              status:
                !rows.length ||
                invalid ||
                conflicts ||
                fileIssues.some((entry) => entry.severity === 'ERROR')
                  ? 'INVALID'
                  : 'PREVIEW_READY',
              validationRevision: batch.mappingRevision,
              validRowCount: rows.length - invalid,
              invalidRowCount: invalid,
              duplicateCount: rows.filter((row) => row.duplicate !== 'DISTINCT')
                .length,
              conflictCount: conflicts,
              issues: asJson(fileIssues),
              claimToken: null,
              claimExpiresAt: null,
            },
            include,
          });
          await this.audit(
            tx,
            ctx,
            id,
            'historical-import.validate',
            requestId,
            {
              mappingRevision: batch.mappingRevision,
              validRowCount: updated.validRowCount,
              invalidRowCount: updated.invalidRowCount,
              conflictCount: conflicts,
            },
          );
          return this.view(updated, tx);
        },
        { timeout: 30_000 },
      );
    } catch (error) {
      await this.db.historicalImportBatch.updateMany({
        where: { id, claimToken, status: 'VALIDATING' },
        data: {
          status: 'FAILED',
          issues: asJson([
            issue(
              error instanceof ImportFileError
                ? error.code
                : 'VALIDATION_FAILED',
            ),
          ]),
        },
      });
      this.uploadError(error);
    } finally {
      await this.release(id, claimToken);
    }
  }
  private async duplicates(
    batch: HistoricalImportBatch,
    rows: Array<ImportPreviewRow & { identity?: SemanticIdentity }>,
  ) {
    const identities = rows.flatMap((row) =>
      row.identity ? [row.identity] : [],
    );
    const existing: SemanticIdentity[] = [];
    for (let offset = 0; offset < identities.length; offset += 300) {
      const chunk = identities.slice(offset, offset + 300);
      const found = await this.db.$queryRaw<
        Array<{
          organizationId: string;
          sourceId: string;
          semanticKey: string;
          semanticPayload: string;
          keySha256: string;
          payloadSha256: string;
        }>
      >(Prisma.sql`
        SELECT r."organizationId",r."sourceId",r."semanticKey",r."semanticPayload",r."keySha256",r."payloadSha256"
        FROM public."HistoricalImportRow" r JOIN public."HistoricalImportBatch" b
          ON b.id=r."batchId" AND b."organizationId"=r."organizationId"
        WHERE r."organizationId"=${batch.organizationId}::uuid AND r."sourceId"=${batch.sourceId}::uuid
          AND r."batchId"<>${batch.id}::uuid AND r.classification='VALID'
          AND r.revision=b."validationRevision" AND b."mappingRevision"=b."validationRevision"
          AND b."expiresAt">CURRENT_TIMESTAMP AND b.status IN ('PREVIEW_READY','INVALID')
          AND (r."keySha256" IN (${Prisma.join(chunk.map((i) => i.keySha256))}) OR r."payloadSha256" IN (${Prisma.join(chunk.map((i) => i.payloadSha256))}))
        LIMIT 20001`);
      if (found.length > 20_000 || existing.length + found.length > 20_000)
        throw new ImportFileError('DUPLICATE_REVIEW_LIMIT');
      for (const row of found)
        if (
          row.semanticKey &&
          row.semanticPayload &&
          row.keySha256 &&
          row.payloadSha256
        )
          existing.push({
            organizationId: row.organizationId,
            sourceId: row.sourceId,
            key: row.semanticKey,
            payload: row.semanticPayload,
            keySha256: row.keySha256,
            payloadSha256: row.payloadSha256,
          });
    }
    type Group = {
      count: number;
      first: SemanticIdentity;
      different?: SemanticIdentity;
    };
    const keys = new Map<string, Group>();
    const payloads = new Map<string, Group>();
    const add = (identity: SemanticIdentity) => {
      const key = keys.get(identity.key);
      if (key) {
        key.count++;
        if (key.first.payload !== identity.payload) key.different = identity;
      } else keys.set(identity.key, { count: 1, first: identity });
      const payload = payloads.get(identity.payload);
      if (payload) {
        payload.count++;
        if (payload.first.key !== identity.key) payload.different = identity;
      } else payloads.set(identity.payload, { count: 1, first: identity });
    };
    existing.forEach(add);
    // Both occurrences receive their classification; no row is silently discarded.
    identities.forEach(add);
    const rank = {
      DISTINCT: 0,
      POSSIBLE_MATCH: 1,
      EXACT_REPLAY: 2,
      CONFLICT: 3,
    };
    for (const row of rows)
      if (row.identity) {
        const key = keys.get(row.identity.key)!;
        const payload = payloads.get(row.identity.payload)!;
        const possible =
          payload.first.key !== row.identity.key
            ? payload.first
            : payload.different;
        const candidates = [
          key.count > 1 ? key.first : undefined,
          key.different,
          possible?.key !== row.identity.key ? possible : undefined,
        ];
        for (const other of candidates) {
          if (!other) continue;
          const classification = classifyHistoricalDuplicate(
            row.identity,
            other,
          );
          if (rank[classification] > rank[row.duplicate])
            row.duplicate = classification;
        }
        if (row.duplicate === 'CONFLICT')
          row.issues.push({
            ...issue('DUPLICATE_CONFLICT'),
            reference: row.reference,
          });
      }
  }
  async preview(ctx: ImportContext, id: string, q: ImportPageDto) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      const batch = await this.batch(tx, ctx, id);
      if (
        !batch.validationRevision ||
        batch.validationRevision !== batch.mappingRevision ||
        batch.status === 'VALIDATING'
      )
        throw new ConflictException();
      const where = {
        organizationId: ctx.organizationId,
        batchId: id,
        revision: batch.validationRevision,
      };
      const [rows, total] = await Promise.all([
        tx.historicalImportRow.findMany({
          where,
          orderBy: { record: 'asc' },
          ...pageArgs(q),
        }),
        tx.historicalImportRow.count({ where }),
      ]);
      return envelope(
        rows.map((row) => ({
          record: row.record,
          reference: row.reference,
          normalized: row.normalized,
          productId: row.productId,
          classification: row.classification,
          duplicate: row.duplicate,
          issues: row.issues,
        })),
        total,
        q,
      );
    });
  }
  async issues(ctx: ImportContext, id: string, q: ImportPageDto) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      const batch = await this.batch(tx, ctx, id);
      if (
        !batch.validationRevision ||
        batch.validationRevision !== batch.mappingRevision
      )
        throw new ConflictException();
      const where = {
        organizationId: ctx.organizationId,
        batchId: id,
        revision: batch.validationRevision,
      };
      const [rows, total] = await Promise.all([
        tx.historicalImportValidationIssue.findMany({
          where,
          orderBy: [{ record: 'asc' }, { sequence: 'asc' }],
          ...pageArgs(q),
        }),
        tx.historicalImportValidationIssue.count({ where }),
      ]);
      return envelope(
        rows.map((row) => row.issue),
        total,
        q,
      );
    });
  }
  async confirm(ctx: ImportContext, id: string, requestId: string) {
    return this.db.$transaction(async (tx) => {
      await this.authorize(tx, ctx);
      const batch = await this.batch(tx, ctx, id);
      if (batch.status !== 'PREVIEW_READY') {
        throw new ConflictException(
          'Hanya batch berstatus PREVIEW_READY yang dapat dikonfirmasi.',
        );
      }
      if (batch.expiresAt <= new Date()) {
        throw new ConflictException('Batch telah kedaluwarsa.');
      }
      if (
        !batch.validationRevision ||
        batch.validationRevision !== batch.mappingRevision
      ) {
        throw new ConflictException('Revisi validasi belum sinkron.');
      }
      if (batch.validRowCount === 0) {
        throw new BadRequestException(
          'Tidak ada baris data valid untuk dikonfirmasi.',
        );
      }

      const validRows = await tx.historicalImportRow.findMany({
        where: {
          organizationId: ctx.organizationId,
          batchId: id,
          revision: batch.validationRevision,
          classification: 'VALID',
        },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              sku: true,
              sellingPrice: true,
            },
          },
        },
        orderBy: { record: 'asc' },
      });

      if (validRows.length > 0) {
        const facts = validRows.map((row) => {
          const norm = row.normalized as unknown as CanonicalHistoricalRow | null;
          let soldAt: Date;
          if (norm && 'soldAt' in norm && norm.soldAt) {
            soldAt = new Date(norm.soldAt);
          } else if (norm && 'salesDate' in norm && norm.salesDate) {
            soldAt = new Date(norm.salesDate);
          } else {
            soldAt = new Date();
          }

          const sourceRecordId =
            norm && 'sourceRecordId' in norm ? norm.sourceRecordId : null;
          const transactionId =
            norm && 'transactionId' in norm ? norm.transactionId : null;
          const quantity = norm?.quantity ?? 1;
          const unitPrice = row.product?.sellingPrice ?? null;
          const totalAmount =
            unitPrice !== null
              ? new Prisma.Decimal(unitPrice).mul(quantity).toFixed(2)
              : null;

          return {
            id: randomUUID(),
            organizationId: ctx.organizationId,
            storeId: batch.storeId,
            sourceId: batch.sourceId,
            productId: row.productId,
            batchId: batch.id,
            record: row.record,
            granularity: batch.granularity,
            soldAt,
            timezone: batch.timezone,
            quantity,
            unitPrice,
            totalAmount,
            sourceRecordId,
            transactionId,
            skuSnapshot: norm?.productSku ?? row.product?.sku ?? 'UNKNOWN',
            nameSnapshot: row.product?.name ?? null,
            unitSnapshot: row.product?.unit ?? null,
            semanticKey: row.semanticKey,
            payloadSha256: row.payloadSha256,
            acceptedAt: new Date(),
          };
        });

        const chunkSize = 500;
        for (let i = 0; i < facts.length; i += chunkSize) {
          const chunk = facts.slice(i, i + chunkSize);
          await tx.historicalSaleFact.createMany({
            data: chunk,
            skipDuplicates: true,
          });
        }
      }

      const updated = await tx.historicalImportBatch.update({
        where: { id: batch.id },
        data: {
          status: 'CONFIRMED',
          acceptedAt: new Date(),
        },
        include: { store: true, source: true },
      });

      await this.audit(
        tx,
        ctx,
        batch.id,
        'historical-import.confirm',
        requestId,
        { validRowCount: validRows.length },
      );

      return this.view(updated, tx);
    });
  }
  /** Operator-invokable service method, intentionally not exposed as an HTTP route.
   * No scheduler is configured. Only >=7-day expired raw files are unlinked;
   * lineage/revisions remain. Orphan reconciliation has the same minimum age. */
  async purgeExpiredRaw(limit = 100) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
      throw new BadRequestException();
    const storage = this.files();
    const now = new Date();
    const candidates = await this.db.historicalImportBatch.findMany({
      where: {
        rawPurgedAt: null,
        retentionUntil: { lte: now },
        expiresAt: { lte: now },
        OR: [{ claimToken: null }, { claimExpiresAt: { lt: now } }],
      },
      orderBy: { retentionUntil: 'asc' },
      take: limit,
    });
    let deleted = 0;
    for (const batch of candidates) {
      const nextStatus = batch.status === 'CONFIRMED' ? 'CONFIRMED' : 'EXPIRED';
      const changed = await this.db.historicalImportBatch.updateMany({
        where: {
          id: batch.id,
          rawPurgedAt: null,
          OR: [{ claimToken: null }, { claimExpiresAt: { lt: now } }],
        },
        data: { status: nextStatus, claimToken: null, claimExpiresAt: null },
      });
      if (!changed.count) continue;
      await storage.delete(batch.storageKey);
      await this.db.historicalImportBatch.update({
        where: { id: batch.id },
        data: { rawPurgedAt: new Date() },
      });
      deleted++;
    }
    const orphans = await storage.purgeOlderThan(
      new Date(now.getTime() - 7 * day),
      async (key) =>
        !(await this.db.historicalImportBatch.findUnique({
          where: { storageKey: key },
          select: { id: true },
        })),
      limit,
    );
    return {
      deleted,
      orphanDeleted: orphans.deleted,
      orphanExamined: orphans.examined,
      hasMoreOrphans: orphans.hasMore,
    };
  }
}
