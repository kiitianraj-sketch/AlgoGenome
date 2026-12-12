import "reflect-metadata";
import { LearningController } from "./learning";
import { GraphAdmin } from "./concepts";
import { TrackerController } from "./tracker";
import { CodeforcesController } from "./codeforces";
import { CoachController } from "./coach";
import { AccountController, requestGuard } from "./accounts";
import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  BadRequestException,
  Controller,
  Get,
  Module,
  Query,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { demoSchema, healthSchema, type Health } from "@prereq/shared";

import { demoReport } from "@prereq/engine";

@Controller("demo")
class DemoController {
  @Get()
  report(@Query("day") day?: string, @Query("persona") persona = "A") {
    if (day !== undefined && day !== "28" && day !== "42")
      throw new BadRequestException("Choose day 28 or 42");
    if (
      persona !== "A" &&
      persona !== "B" &&
      persona !== "C" &&
      persona !== "D"
    )
      throw new BadRequestException("Unknown demo learner");
    return demoSchema.parse(demoReport(day === "42", persona));
  }
}

@Controller("health")
class HealthController {
  @Get()
  read(): Health {
    return healthSchema.parse({ service: "Prereq", status: "ready" });
  }
}

@Module({
  controllers: [
    HealthController,
    DemoController,
    AccountController,
    CodeforcesController,
    GraphAdmin,
    TrackerController,
    LearningController,
    CoachController,
  ],
})
class AppModule {}

/** Configure the same API for the server and integration tests. */
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: false,
  });
  app.use(requestGuard);
  app.useBodyParser("json", { limit: "12mb" });
  app.setGlobalPrefix("api");
  const config = new DocumentBuilder()
    .setTitle("Prereq API")
    .setVersion("0.1")
    .build();
  SwaggerModule.setup(
    "api/docs",
    app,
    SwaggerModule.createDocument(app, config),
  );
  return app;
}
