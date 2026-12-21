/** A store at its merchant's own domain, as the dashboard and staff see it (docs/features/sites/own-domains.md). */
import { ApiProperty } from "@nestjs/swagger";
import { IsString, Length } from "class-validator";
import { StoreDomainProblem, StoreDomainStatus } from "@/generated/prisma/enums";
import { DOMAIN_RECORD_PURPOSES } from "./own-domain-rules";

export const DOMAIN_TYPED_MAX = 300;
const REASON = { min: 3, max: 500 } as const;

export class DomainRecordDto {
  @ApiProperty({ enum: DOMAIN_RECORD_PURPOSES, enumName: "DomainRecordPurpose", description: "`proof`: shows whose domain it is. `route`: sends visitors to the store." })
  purpose!: (typeof DOMAIN_RECORD_PURPOSES)[number];

  @ApiProperty({ enum: ["TXT", "CNAME"], enumName: "DomainRecordType" })
  type!: "TXT" | "CNAME";

  @ApiProperty({ description: "The record's whole name.", example: "_orvistra.example.com" })
  name!: string;

  @ApiProperty({ description: "The name without the domain, as most domain companies ask for it.", example: "_orvistra" })
  host!: string;

  @ApiProperty({ example: "orvistra-verify=0123456789abcdef0123456789abcdef" })
  value!: string;

  @ApiProperty({ description: "The last look found it." })
  found!: boolean;
}

export class ConnectedDomainDto {
  @ApiProperty({ example: "www.example.com" })
  hostname!: string;

  @ApiProperty({ enum: Object.values(StoreDomainStatus), enumName: "StoreDomainStatus", description: "`unproved`: its TXT record was not seen yet. `connecting`: proved, and not reachable with a certificate yet. `live`: the store is there. `stopped`: not connected in time, or refused; a check starts it again." })
  status!: StoreDomainStatus;

  @ApiProperty({ enum: Object.values(StoreDomainProblem), enumName: "StoreDomainProblem", nullable: true, description: "What the last look found in the way. `taken`: another store proved this domain first. `securing`: visitors arrive, and the certificate is being issued. On a live domain: a first failed look, about to be confirmed." })
  problem!: StoreDomainProblem | null;

  @ApiProperty({ description: "Visitors are sent there now: it is live and the plan includes it." })
  inUse!: boolean;

  @ApiProperty({ type: [DomainRecordDto], description: "The records to add at the domain company." })
  records!: DomainRecordDto[];

  @ApiProperty({ type: String, nullable: true, description: "For a `www`: the bare domain, to forward to it at the domain company.", example: "example.com" })
  forwardFrom!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  checkedAt!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "While it waits: when it is given up." })
  waitsUntil!: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  liveAt!: string | null;
}

export class OwnDomainDto {
  @ApiProperty({ description: "Domains can be connected now: the `own_domains` flag is on and this server has a service for them." })
  open!: boolean;

  @ApiProperty({ description: "The account's plan includes a store's own domain." })
  included!: boolean;

  @ApiProperty({ description: "Days a domain is given to be proved, and then to be connected.", example: 7 })
  waitDays!: number;

  @ApiProperty({ type: ConnectedDomainDto, nullable: true, description: "Null: none was asked for." })
  domain!: ConnectedDomainDto | null;
}

export class ConnectDomainDto {
  @ApiProperty({ description: "A hostname, or an address pasted whole. A bare domain means its `www`.", example: "www.example.com" })
  @IsString()
  @Length(1, DOMAIN_TYPED_MAX)
  hostname!: string;
}

export class StaffRemoveDomainDto {
  @ApiProperty({ description: "For the audit record." })
  @IsString()
  @Length(REASON.min, REASON.max)
  reason!: string;
}

export class StaffConnectDomainDto extends StaffRemoveDomainDto {
  @ApiProperty({ description: "A hostname, or an address pasted whole. A bare domain means its `www`.", example: "www.example.com" })
  @IsString()
  @Length(1, DOMAIN_TYPED_MAX)
  hostname!: string;
}

export class DomainNumbersDto {
  @ApiProperty({ description: "This server has a service for own domains." })
  offered!: boolean;

  @ApiProperty()
  live!: number;

  @ApiProperty()
  connecting!: number;

  @ApiProperty()
  unproved!: number;

  @ApiProperty()
  stopped!: number;

  @ApiProperty({ description: "Hostnames to take off the service that routes them, each costing money until then." })
  removalsWaiting!: number;

  @ApiProperty({ description: "Those that could not be removed after every try: a person must." })
  removalsStuck!: number;
}
