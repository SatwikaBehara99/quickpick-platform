import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@quickpick/shared-types';
import { resolveJwtSecret } from '../../config/security.config';
import { PrismaService } from '../../database/prisma.service';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: AuthenticatedUser;
    }>();

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('Bearer token is empty.');
    }

    try {
      const secret = resolveJwtSecret(this.configService);
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret,
      });

      let resolvedRole = payload.role;
      let resolvedEmail = payload.email;

      if (this.prisma) {
        const account = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, email: true, role: true, isActive: true },
        });
        if (!account || !account.isActive) {
          throw new UnauthorizedException('Account is suspended or no longer active.');
        }
        resolvedRole = account.role as UserRole;
        resolvedEmail = account.email;
      }

      request.user = {
        userId: payload.sub,
        email: resolvedEmail,
        role: resolvedRole,
      };
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      throw new UnauthorizedException('Invalid or expired authentication token.');
    }
  }
}
