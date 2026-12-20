/** What the API takes and answers for a store's own payment gateway (docs/features/commerce/online-payment.md). Never a secret key. */
import { ApiProperty } from "@nestjs/swagger";
import { IsObject, IsString, MaxLength } from "class-validator";

export class GatewayKeyFieldDto {
  @ApiProperty({ example: "secretKey", description: "The key's name, for the form's field and its text." })
  name!: string;

  @ApiProperty({ description: "Never shown again once saved, even in part." })
  secret!: boolean;
}

export class OfferedGatewayDto {
  @ApiProperty({ example: "simulated", description: "STORE_GATEWAY_NAMES." })
  name!: string;

  @ApiProperty({ description: "Takes no money: labelled \"test\"." })
  simulated!: boolean;

  @ApiProperty({ type: [GatewayKeyFieldDto] })
  keyFields!: GatewayKeyFieldDto[];
}

export class ConnectedGatewayDto {
  @ApiProperty({ example: "simulated" })
  gateway!: string;

  @ApiProperty()
  simulated!: boolean;

  @ApiProperty({ type: "object", additionalProperties: { type: "string" }, description: "The values of the fields that are not secret. Secret ones are never answered." })
  shown!: Record<string, string>;

  @ApiProperty({ enum: ["working", "stopped"], enumName: "StoreGatewayState", description: "`stopped`: the gateway refused the keys since; checkout offers cash only until it is connected again." })
  state!: "working" | "stopped";

  @ApiProperty({ format: "date-time" })
  connectedAt!: string;

  @ApiProperty({ format: "date-time", description: "Its last test call that passed." })
  checkedAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  stoppedAt!: string | null;
}

export class PaymentSettingsDto {
  @ApiProperty({ description: "Whether a gateway can be connected now: the `store_payments` flag is on, a gateway is offered and keys can be sealed." })
  open!: boolean;

  @ApiProperty({ type: [OfferedGatewayDto], description: "The gateways that can be connected." })
  gateways!: OfferedGatewayDto[];

  @ApiProperty({ type: ConnectedGatewayDto, nullable: true })
  connected!: ConnectedGatewayDto | null;
}

export class ConnectGatewayDto {
  @ApiProperty({ example: "simulated" })
  @IsString()
  @MaxLength(40)
  gateway!: string;

  @ApiProperty({ type: "object", additionalProperties: { type: "string" }, description: "Each of the gateway's `keyFields`, by name. Tested with the gateway, then sealed; never answered back." })
  @IsObject()
  keys!: Record<string, string>;
}

export class OnlinePaymentNumbersDto {
  @ApiProperty({ description: "Stores with a gateway connected." })
  storesConnected!: number;

  @ApiProperty({ description: "Of those, stopped: the gateway refused their keys." })
  storesStopped!: number;

  @ApiProperty({ description: "Orders waiting for their payment now." })
  awaiting!: number;

  @ApiProperty({ description: "Payments in the last 7 days by how they ended." })
  paidLast7Days!: number;

  @ApiProperty()
  endedUnpaidLast7Days!: number;

  @ApiProperty({ description: "Gateway messages in the last 7 days that did not match what was asked (store, order, amount or currency), and marked nothing." })
  mismatchesLast7Days!: number;
}
