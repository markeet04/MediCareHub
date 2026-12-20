import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, type CreateUserResponse, type ResetPasswordResponse, type UserView } from '@hp/shared';
import { CurrentUser, Roles } from '../common/auth/decorators';
import type { RequestUser } from '../common/auth/request-user';
import { CreateUserDto, UpdateUserDto, UserQueryDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** Managers can list staff (e.g. to assign complaints); only admins can change accounts. */
  @Roles(Role.ADMIN, Role.MANAGER)
  @Get()
  list(@Query() q: UserQueryDto): Promise<UserView[]> {
    return this.users.list(q);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<UserView> {
    return this.users.get(id);
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateUserDto, @CurrentUser() user: RequestUser): Promise<CreateUserResponse> {
    return this.users.create(dto, user);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto, @CurrentUser() user: RequestUser): Promise<UserView> {
    return this.users.update(id, dto, user);
  }

  @Roles(Role.ADMIN)
  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: RequestUser): Promise<ResetPasswordResponse> {
    return this.users.resetPassword(id, user);
  }
}
