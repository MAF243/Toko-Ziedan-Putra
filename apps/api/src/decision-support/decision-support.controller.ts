import { Body, Controller, Get, Post, Req, SetMetadata } from '@nestjs/common';
import { Permission } from '../security/policy';
import { tenant, type AppRequest } from '../security/context';
import { DecisionSupportService } from './decision-support.service';
import {
  CriterionDefinition,
  EvaluateDecisionQueryDto,
  TopsisEvaluationResponse,
} from './decision-support.dto';

@Controller('organizations/:orgId/decision-support')
export class DecisionSupportController {
  constructor(
    private readonly decisionSupportService: DecisionSupportService,
  ) {}

  @Get('criteria')
  @Permission('decision-support.read')
  @SetMetadata('businessQuery', true)
  getCriteria(): CriterionDefinition[] {
    return this.decisionSupportService.getCriteria();
  }

  @Post('evaluate')
  @Permission('decision-support.read')
  @SetMetadata('businessQuery', true)
  async evaluate(
    @Req() req: AppRequest,
    @Body() body: EvaluateDecisionQueryDto,
  ): Promise<TopsisEvaluationResponse> {
    return this.decisionSupportService.evaluate(tenant(req), body ?? {});
  }
}
