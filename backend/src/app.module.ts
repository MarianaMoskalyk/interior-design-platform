import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AdviceController } from './ai/advice.controller.js';
import { AiStatusController } from './ai/ai-status.controller.js';
import { AdviceService } from './ai/advice.service.js';
import { GeminiClient } from './ai/gemini.client.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService, SESSION_MS } from './auth/auth.service.js';
import { AdminController } from './catalog/admin.controller.js';
import { CatalogController } from './catalog/catalog.controller.js';
import { PrismaService } from './prisma/prisma.service.js';
import { ProjectsController } from './projects/projects.controller.js';
import { SharedController } from './projects/shared.controller.js';
import { AdminUsersController } from './users/admin-users.controller.js';
import { ProjectsService } from './projects/projects.service.js';
import { CommentsService } from './projects/comments.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET?.trim() ?? '';
        if (secret.length < 32)
          throw new Error(
            'Задайте JWT_SECRET у .env (щонайменше 32 символи, див. .env.example)',
          );
        return {
          secret,
          signOptions: { algorithm: 'HS256', expiresIn: SESSION_MS / 1000 },
          verifyOptions: { algorithms: ['HS256'] },
        };
      },
    }),
  ],
  controllers: [
    AuthController,
    CatalogController,
    AdminController,
    AdminUsersController,
    ProjectsController,
    SharedController,
    AdviceController,
    AiStatusController,
  ],
  providers: [
    PrismaService,
    AuthService,
    ProjectsService,
    CommentsService,
    AdviceService,
    GeminiClient,
  ],
})
export class AppModule {}
