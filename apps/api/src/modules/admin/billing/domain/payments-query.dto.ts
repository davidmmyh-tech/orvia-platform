/** The filters of staff's payments list (subscriptions-and-payments.md). */
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { PaymentKind, PaymentStatus, PriceRegion } from "@/generated/prisma/enums";

export class PaymentsQueryDto {
  @ApiPropertyOptional({ description: "Only this provider's payments.", example: "simulated" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  provider?: string;

  @ApiPropertyOptional({ enum: PriceRegion, enumName: "PriceRegion", description: "Only this slot (region)." })
  @IsOptional()
  @IsIn(Object.values(PriceRegion))
  slot?: PriceRegion;

  @ApiPropertyOptional({ enum: PaymentStatus, enumName: "PaymentStatus" })
  @IsOptional()
  @IsIn(Object.values(PaymentStatus))
  status?: PaymentStatus;

  @ApiPropertyOptional({ enum: PaymentKind, enumName: "PaymentKind" })
  @IsOptional()
  @IsIn(Object.values(PaymentKind))
  kind?: PaymentKind;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}
