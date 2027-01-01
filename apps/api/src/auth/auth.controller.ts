import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Res,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { LoginDto, RegisterDto } from './auth.dto';
import { Public } from '../security/policy';
import { authenticated, type AppRequest } from '../security/context';
import { Database } from '../database';
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly db: Database,
  ) {}
  @Public()
  @Get('csrf')
  async csrf(
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = req.authSession ?? (await this.sessions.issue(req, res));
    return { csrfToken: session.csrfToken };
  }
  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.register(dto, req.requestId);
    const session = await this.sessions.issue(req, res, user.id);
    return { user, csrfToken: session.csrfToken };
  }
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.auth.login(dto, req.requestId);
    const session = await this.sessions.issue(req, res, user.id);
    return { user, csrfToken: session.csrfToken };
  }
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.db.auditLog.create({
      data: {
        action: 'auth.logout',
        actorUserId: authenticated(req).userId,
        requestId: req.requestId,
      },
    });
    await this.sessions.revoke(req, res);
  }
  @Get('me')
  async me(@Req() req: AppRequest) {
    const session = authenticated(req);
    return {
      user: await this.auth.me(session.userId),
      activeOrganizationId: session.activeOrganizationId,
    };
  }
}
