import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

export class CompleteShareDTO {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  @Matches(/^[A-Za-z0-9_-]+$/)
  e2eKey?: string;
}

export class BridgeUploadTokenDTO {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  label?: string;
}
