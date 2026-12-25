import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../common/config/app-config.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { prismaClientOptions } from './prisma-client.js';

/** PrismaClient sebagai provider NestJS; terhubung saat startup agar kegagalan database terdeteksi dini. */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(prismaClientOptions(config.databaseUrl));
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
