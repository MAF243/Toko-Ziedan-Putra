import { SetMetadata } from '@nestjs/common';
export const Public = () => SetMetadata('public', true);
export const Permission = (permission: string) =>
  SetMetadata('permission', permission);
export const RecentAuth = () => SetMetadata('recentAuth', true);
