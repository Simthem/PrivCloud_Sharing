import { IsOptional, IsString } from "class-validator";

export class OAuthCallbackDto {
  @IsString()
  code: string;

  @IsString()
  state: string;

  // Populated by the controller from the state cookie.
  @IsOptional()
  nonce?: string;

  // Populated by the controller from the PKCE cookie.
  @IsOptional()
  codeVerifier?: string;
}
