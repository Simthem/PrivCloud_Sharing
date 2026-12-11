import {
  ArrayMaxSize,
  IsString,
  IsIn,
  IsInt,
  IsOptional,
  IsArray,
  IsUUID,
  IsJSON,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export const GRANT_ALGORITHM_X25519 = "x25519-aes256gcm";
// X25519 and ML-KEM-768 shared secrets combined through HKDF-SHA-256.
export const GRANT_ALGORITHM_HYBRID = "x25519-mlkem768-aes256gcm";

export class RegisterIdentityKeyDTO {
  @IsIn(["X25519", "Ed25519"])
  keyType: string;

  @IsString()
  @MaxLength(256)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: "publicKey must be base64url" })
  publicKey: string;

  @IsString()
  @MaxLength(512)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: "encryptedPrivateKey must be base64url",
  })
  encryptedPrivateKey: string;

  @IsOptional()
  @IsIn(["x25519", "ed25519", "x25519-ml-kem-768"])
  algorithm?: string;
}

export class RotateIdentityKeyDTO {
  @IsIn(["X25519", "Ed25519"])
  keyType: string;

  @IsString()
  @MaxLength(256)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: "publicKey must be base64url" })
  publicKey: string;

  @IsString()
  @MaxLength(512)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: "encryptedPrivateKey must be base64url",
  })
  encryptedPrivateKey: string;

  @IsOptional()
  @IsIn(["x25519", "ed25519", "x25519-ml-kem-768"])
  algorithm?: string;
}

export class CreateAccessGrantDTO {
  @IsString()
  @MaxLength(1024)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: "encryptedFileKey must be base64url",
  })
  encryptedFileKey: string;

  @IsString()
  @MaxLength(256)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: "ephemeralPublicKey must be base64url",
  })
  ephemeralPublicKey: string;

  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: "nonce must be base64url" })
  nonce: string;

  @IsString()
  @MaxLength(128)
  recipientUserId: string;

  @IsOptional()
  @IsIn([GRANT_ALGORITHM_X25519, GRANT_ALGORITHM_HYBRID])
  algorithm?: string;

  // Hybrid grants only: the ML-KEM-768 ciphertext (1088 bytes, base64url).
  @IsOptional()
  @IsString()
  @Length(1451, 1451)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: "kemCiphertext must be base64url" })
  kemCiphertext?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  fileId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  teamFileId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  shareId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8192)
  encryptedNotification?: string;
}

export class BulkCreateGrantsDTO {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAccessGrantDTO)
  grants: CreateAccessGrantDTO[];
}

const BASE64URL = /^[A-Za-z0-9_-]+$/;

// The classical wrap it replaces is named so a grant changed meanwhile is left.
export class UpgradeAccessGrantDTO {
  @IsUUID()
  id: string;

  @IsString()
  @MaxLength(1024)
  @Matches(BASE64URL)
  previousEncryptedFileKey: string;

  @IsString()
  @MaxLength(256)
  @Matches(BASE64URL)
  previousEphemeralPublicKey: string;

  @IsString()
  @MaxLength(64)
  @Matches(BASE64URL)
  previousNonce: string;

  @IsString()
  @MaxLength(1024)
  @Matches(BASE64URL)
  encryptedFileKey: string;

  @IsString()
  @MaxLength(256)
  @Matches(BASE64URL)
  ephemeralPublicKey: string;

  @IsString()
  @MaxLength(64)
  @Matches(BASE64URL)
  nonce: string;

  @IsString()
  @Length(1451, 1451)
  @Matches(BASE64URL)
  kemCiphertext: string;
}

export class UpgradeAccessGrantsDTO {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => UpgradeAccessGrantDTO)
  grants: UpgradeAccessGrantDTO[];
}

export class RevokeGrantDTO {
  @IsString()
  grantId: string;
}

export class CreateEnrollmentTokenDTO {
  @IsIn(["ONBOARDING", "TEAM_JOIN", "DEVICE_ADD"])
  purpose: string;

  @IsOptional()
  @IsString()
  teamId?: string;

  @IsOptional()
  @IsJSON()
  @MaxLength(4096)
  metadata?: string;

  // Expiry in hours (default: 48h)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(168)
  expiresInHours?: number;
}

export class ConsumeEnrollmentTokenDTO {
  @IsString()
  token: string;

  // The user's new public key to register upon enrollment
  @IsOptional()
  @IsString()
  publicKey?: string;
}

export class RegisterPQKeyDTO {
  @IsOptional()
  @IsIn(["ML-KEM-768", "ML-KEM-1024"])
  variant?: string;

  @IsString()
  @MaxLength(4096) // ML-KEM public keys are larger than X25519
  publicKey: string;

  @IsString()
  @MaxLength(8192) // ML-KEM private keys are ~2400 bytes
  encryptedPrivateKey: string;
}

export class PublicKeysBatchDTO {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  userIds: string[];
}

class RewrappedPrivateKeyDTO {
  @IsString()
  @MaxLength(64)
  id: string;

  @IsString()
  @MaxLength(8192)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: "encryptedPrivateKey must be base64url",
  })
  encryptedPrivateKey: string;
}

export class RewrapIdentityKeysDTO {
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => RewrappedPrivateKeyDTO)
  keys: RewrappedPrivateKeyDTO[];

  @IsOptional()
  @ValidateNested()
  @Type(() => RewrappedPrivateKeyDTO)
  pqKey?: RewrappedPrivateKeyDTO;
}
