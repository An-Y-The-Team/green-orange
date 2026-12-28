import { Module } from "@nestjs/common";

import { AttachmentsModule } from "./attachments/attachments.module";
import { AuthModule } from "./auth/auth.module";
import { ClientsModule } from "./clients/clients.module";
import { CompanyModule } from "./company/company.module";
import { ContractsModule } from "./contracts/contracts.module";
import { CrewModule } from "./crew/crew.module";
import { DispatchesModule } from "./dispatches/dispatches.module";
import { HealthController } from "./health/health.controller";
import { PaperworkModule } from "./paperwork/paperwork.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProjectsModule } from "./projects/projects.module";
import { QuotesModule } from "./quotes/quotes.module";
import { ReceivablesModule } from "./receivables/receivables.module";
import { WorkerModule } from "./worker/worker.module";
import { ZaloModule } from "./zalo/zalo.module";

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ClientsModule,
    ProjectsModule,
    AttachmentsModule,
    QuotesModule,
    ContractsModule,
    CompanyModule,
    PaperworkModule,
    CrewModule,
    DispatchesModule,
    ReceivablesModule,
    WorkerModule,
    ZaloModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
