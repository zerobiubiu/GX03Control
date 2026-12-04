export interface FirmwarePackage {
  key: string;
  version: string;
  filename: string;
  md5: string;
  actualMd5: string;
  size: number;
  exists: boolean;
  md5Ok: boolean;
}

export interface FirmwareInfo {
  root: string;
  packages: FirmwarePackage[];
  upgradeAllowed: boolean;
}
