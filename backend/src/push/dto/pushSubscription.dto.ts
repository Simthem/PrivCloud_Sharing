import { IsNotEmpty, IsString, IsUrl, MaxLength } from "class-validator";

export class PushSubscriptionDto {
  // Push services are always named, an IP address would be an internal host.
  @IsUrl({
    protocols: ["https"],
    require_protocol: true,
    require_tld: true,
    host_blacklist: [/^[\d.]+$/, /:/],
  })
  @MaxLength(2048)
  endpoint: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  p256dh: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  auth: string;
}

export class PushUnsubscribeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  endpoint: string;
}
