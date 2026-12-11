import { Global, Injectable, Module } from "@nestjs/common";

/** The current time. Inject it instead of calling Date.now(), so tests control time (testing skill, rule 4). */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}

@Global()
@Module({ providers: [Clock], exports: [Clock] })
export class ClockModule {}
