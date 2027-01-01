import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  ParseUUIDPipe,
} from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { MemberService } from './member.service';
import {
  OrganizationDto,
  SwitchDto,
  InvitationDto,
  AcceptDto,
  RoleDto,
} from './organization.dto';
import { authenticated, tenant, type AppRequest } from '../security/context';
import { Permission, RecentAuth } from '../security/policy';
@Controller('organizations')
export class OrganizationController {
  constructor(
    private readonly organizations: OrganizationService,
    private readonly members: MemberService,
  ) {}
  @Get() list(@Req() req: AppRequest) {
    return this.organizations.list(authenticated(req).userId);
  }
  @Post() create(@Req() req: AppRequest, @Body() dto: OrganizationDto) {
    const s = authenticated(req);
    return this.organizations.create(s.userId, s.id, dto, req.requestId);
  }
  @Post('switch') switch(@Req() req: AppRequest, @Body() dto: SwitchDto) {
    const s = authenticated(req);
    return this.organizations.switch(s.userId, s.id, dto.organizationId);
  }
  @Post('invitations/accept') @RecentAuth() accept(
    @Req() req: AppRequest,
    @Body() dto: AcceptDto,
  ) {
    return this.members.accept(
      authenticated(req).userId,
      dto.token,
      req.requestId,
    );
  }
  @Get(':orgId') @Permission('organization.read') get(@Req() req: AppRequest) {
    return this.organizations.get(tenant(req));
  }
  @Patch(':orgId') @Permission('organization.update') update(
    @Req() req: AppRequest,
    @Body() dto: OrganizationDto,
  ) {
    return this.organizations.update(tenant(req), dto, req.requestId);
  }
  @Get(':orgId/roles') @Permission('role.read') roles() {
    return this.organizations.roles();
  }
  @Get(':orgId/audit') @Permission('audit.read') audit(@Req() req: AppRequest) {
    return this.organizations.audit(tenant(req));
  }
  @Get(':orgId/members') @Permission('member.read') listMembers(
    @Req() req: AppRequest,
  ) {
    return this.members.list(tenant(req));
  }
  @Post(':orgId/members') @Permission('member.invite') @RecentAuth() invite(
    @Req() req: AppRequest,
    @Body() dto: InvitationDto,
  ) {
    return this.members.invite(tenant(req), dto, req.requestId);
  }
  @Patch(':orgId/members/:id') @Permission('member.update') @RecentAuth() role(
    @Req() req: AppRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RoleDto,
  ) {
    return this.members.change(tenant(req), id, dto, req.requestId);
  }
  @Delete(':orgId/members/:id')
  @Permission('member.remove')
  @RecentAuth()
  remove(@Req() req: AppRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.members.change(tenant(req), id, undefined, req.requestId);
  }
}
